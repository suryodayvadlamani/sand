import { Inject, Injectable, Module, type OnModuleDestroy } from '@nestjs/common';
import { Queue } from 'bullmq';
import type { BaseConfig } from '../config/config.js';
import { CONFIG } from '../platform/tokens.js';
import { captureTrace } from '../telemetry/tracing.js';
import { JOB_NAMES, QUEUE_NAMES, type DeleteAccountJob, type ScoreInterviewJob } from './jobs.js';

const DAY_SECONDS = 24 * 60 * 60;

/** Puts work on the queue. The worker app is the only consumer. */
@Injectable()
export class JobQueue implements OnModuleDestroy {
  private readonly privacy: Queue<DeleteAccountJob>;
  private readonly interviews: Queue<ScoreInterviewJob>;

  constructor(@Inject(CONFIG) config: BaseConfig) {
    const connection = { url: config.redisUrl, maxRetriesPerRequest: 2 };
    this.privacy = new Queue(QUEUE_NAMES.privacy, {
      connection,
      defaultJobOptions: {
        attempts: 5,
        backoff: { type: 'exponential', delay: 5_000 },
        removeOnComplete: { age: DAY_SECONDS },
        removeOnFail: { age: 30 * DAY_SECONDS },
      },
    });
    this.interviews = new Queue(QUEUE_NAMES.interviews, {
      connection,
      defaultJobOptions: {
        // Someone is waiting for the result, so it gives up within about a minute.
        attempts: 3,
        backoff: { type: 'exponential', delay: 10_000 },
        removeOnComplete: { age: DAY_SECONDS },
        removeOnFail: { age: 30 * DAY_SECONDS },
      },
    });
  }

  async scoreInterview(interviewId: string): Promise<void> {
    await this.interviews.add(JOB_NAMES.scoreInterview, { interviewId, trace: captureTrace() });
  }

  async deleteAccount(userId: string): Promise<void> {
    await this.privacy.add(
      JOB_NAMES.deleteAccount,
      { userId, trace: captureTrace() },
      // One deletion per person, however many times the button is pressed.
      { jobId: `delete-account-${userId}` },
    );
  }

  async onModuleDestroy(): Promise<void> {
    await Promise.all([this.privacy.close(), this.interviews.close()]);
  }
}

@Module({ providers: [JobQueue], exports: [JobQueue] })
export class QueueModule {}
