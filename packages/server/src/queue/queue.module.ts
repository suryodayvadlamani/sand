import { Inject, Injectable, Module, type OnModuleDestroy } from '@nestjs/common';
import { Queue } from 'bullmq';
import type { BaseConfig } from '../config/config.js';
import { CONFIG } from '../platform/tokens.js';
import { captureTrace } from '../telemetry/tracing.js';
import { JOB_NAMES, QUEUE_NAMES, type DeleteAccountJob } from './jobs.js';

const DAY_SECONDS = 24 * 60 * 60;

/** Puts work on the queue. The worker app is the only consumer. */
@Injectable()
export class JobQueue implements OnModuleDestroy {
  private readonly privacy: Queue<DeleteAccountJob>;

  constructor(@Inject(CONFIG) config: BaseConfig) {
    this.privacy = new Queue(QUEUE_NAMES.privacy, {
      connection: { url: config.redisUrl, maxRetriesPerRequest: 2 },
      defaultJobOptions: {
        attempts: 5,
        backoff: { type: 'exponential', delay: 5_000 },
        removeOnComplete: { age: DAY_SECONDS },
        removeOnFail: { age: 30 * DAY_SECONDS },
      },
    });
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
    await this.privacy.close();
  }
}

@Module({ providers: [JobQueue], exports: [JobQueue] })
export class QueueModule {}
