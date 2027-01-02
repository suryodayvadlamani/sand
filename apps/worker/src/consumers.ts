import {
  Inject,
  Injectable,
  type BeforeApplicationShutdown,
  type OnApplicationBootstrap,
} from '@nestjs/common';
import { metrics } from '@opentelemetry/api';
import {
  CONFIG,
  continueTrace,
  deleteAccountJobSchema,
  JOB_NAMES,
  LOGGER,
  QUEUE_NAMES,
  scoreInterviewJobSchema,
  withSpan,
  type BaseConfig,
  type Logger,
} from '@sanvad/server';
import * as Sentry from '@sentry/node';
import { Queue, UnrecoverableError, Worker, type ConnectionOptions, type Job } from 'bullmq';
import { AccountEraser } from './jobs/account-eraser.js';
import { InterviewScorer } from './jobs/interview-scorer.js';
import { Maintenance } from './jobs/maintenance.js';

const MINUTE_MS = 60_000;
/** Scoring mostly waits for the model, so one person's interview need not hold up the next. */
const INTERVIEWS_AT_ONCE = 5;
const queueJobs = metrics.getMeter('sanvad.queue').createObservableGauge('sanvad.queue.jobs', {
  description: 'Jobs by queue and state',
});
const oldestJobAge = metrics
  .getMeter('sanvad.queue')
  .createObservableGauge('sanvad.queue.oldest_waiting_age', {
    unit: 's',
    description: 'How long the next job in line has been waiting',
  });

/** Connects queues to the job classes. Holds no business rules of its own. */
@Injectable()
export class Consumers implements OnApplicationBootstrap, BeforeApplicationShutdown {
  private readonly workers: Worker[] = [];
  private readonly queues: Queue[] = [];
  private readonly connection: ConnectionOptions;

  constructor(
    @Inject(CONFIG) config: BaseConfig,
    @Inject(LOGGER) private readonly logger: Logger,
    @Inject(AccountEraser) private readonly eraser: AccountEraser,
    @Inject(InterviewScorer) private readonly scorer: InterviewScorer,
    @Inject(Maintenance) private readonly maintenance: Maintenance,
  ) {
    this.connection = { url: config.redisUrl, maxRetriesPerRequest: null };
  }

  async onApplicationBootstrap(): Promise<void> {
    this.consume(QUEUE_NAMES.privacy, (job) => this.runPrivacyJob(job));
    this.consume(QUEUE_NAMES.maintenance, (job) => this.runMaintenanceJob(job));
    this.consume(QUEUE_NAMES.interviews, (job) => this.runInterviewJob(job), INTERVIEWS_AT_ONCE);

    const schedule = this.openQueue(QUEUE_NAMES.maintenance);
    this.openQueue(QUEUE_NAMES.privacy);
    this.openQueue(QUEUE_NAMES.interviews);
    const keep = { removeOnComplete: 10, removeOnFail: 100 };
    await schedule.upsertJobScheduler(
      JOB_NAMES.recoverStaleAttempts,
      { every: 5 * MINUTE_MS },
      { opts: keep },
    );
    await schedule.upsertJobScheduler(
      JOB_NAMES.recoverStaleInterviews,
      { every: 5 * MINUTE_MS },
      { opts: keep },
    );
    await schedule.upsertJobScheduler(
      JOB_NAMES.purgeExpiredVerifications,
      { every: 60 * MINUTE_MS },
      { opts: keep },
    );

    queueJobs.addCallback(async (result) => {
      for (const queue of this.queues) {
        const counts = await queue.getJobCounts('waiting', 'active', 'failed');
        for (const [state, count] of Object.entries(counts))
          result.observe(count, { queue: queue.name, state });
      }
    });
    oldestJobAge.addCallback(async (result) => {
      for (const queue of this.queues) {
        const [oldest] = await queue.getJobs('waiting', 0, 0, true);
        // Scheduled jobs are created early, so their wait starts when they fall due.
        const dueAt = oldest ? oldest.timestamp + (oldest.opts.delay ?? 0) : Date.now();
        result.observe(Math.max(0, Date.now() - dueAt) / 1_000, { queue: queue.name });
      }
    });
  }

  /** Waits for running jobs before the database and Redis connections close. */
  async beforeApplicationShutdown(): Promise<void> {
    await Promise.allSettled([...this.workers, ...this.queues].map((item) => item.close()));
  }

  private async runPrivacyJob(job: Job): Promise<string> {
    if (job.name !== JOB_NAMES.deleteAccount)
      throw new UnrecoverableError(`Unknown job ${job.name}`);
    const payload = deleteAccountJobSchema.safeParse(job.data);
    if (!payload.success) throw new UnrecoverableError('Invalid delete-account payload');
    return continueTrace(payload.data.trace, () =>
      withSpan('job delete-account', () => this.eraser.erase(payload.data.userId)),
    );
  }

  private async runInterviewJob(job: Job): Promise<string> {
    const payload = scoreInterviewJobSchema.safeParse(job.data);
    if (!payload.success) throw new UnrecoverableError('Invalid score-interview payload');
    const { interviewId, trace } = payload.data;
    return continueTrace(trace, () =>
      withSpan('job score-interview', async () => {
        try {
          return await this.scorer.score(interviewId);
        } catch (error) {
          const isLastTry = job.attemptsMade + 1 >= (job.opts.attempts ?? 1);
          if (isLastTry) await this.scorer.giveUp(interviewId);
          throw error;
        }
      }),
    );
  }

  private runMaintenanceJob(job: Job): Promise<number> {
    switch (job.name) {
      case JOB_NAMES.recoverStaleAttempts:
        return withSpan('job recover-stale-attempts', () =>
          this.maintenance.recoverStaleAttempts(),
        );
      case JOB_NAMES.recoverStaleInterviews:
        return withSpan('job recover-stale-interviews', () =>
          this.maintenance.recoverStaleInterviews(),
        );
      case JOB_NAMES.purgeExpiredVerifications:
        return withSpan('job purge-expired-verifications', () =>
          this.maintenance.purgeExpiredVerifications(),
        );
      default:
        throw new UnrecoverableError(`Unknown job ${job.name}`);
    }
  }

  private consume(queue: string, handler: (job: Job) => Promise<unknown>, concurrency = 1): void {
    const worker = new Worker(queue, handler, { connection: this.connection, concurrency });
    worker.on('completed', (job, result: unknown) =>
      this.logger.info({ job: job.name, jobId: job.id, result }, 'Job completed'),
    );
    worker.on('failed', (job, error) => {
      this.logger.error(
        { err: error, job: job?.name, jobId: job?.id, attempt: job?.attemptsMade },
        'Job failed',
      );
      Sentry.captureException(error);
    });
    worker.on('error', (error) => this.logger.warn({ err: error }, 'Worker connection error'));
    this.workers.push(worker);
  }

  private openQueue(name: string): Queue {
    const queue = new Queue(name, { connection: this.connection });
    queue.on('error', (error) => this.logger.warn({ err: error }, 'Queue connection error'));
    this.queues.push(queue);
    return queue;
  }
}
