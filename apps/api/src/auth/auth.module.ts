import { Global, Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import type { Database } from '@sanvad/db';
import { AuditLog, CONFIG, DATABASE, LOGGER, type Logger } from '@sanvad/server';
import type { ApiConfig } from '../config.js';
import { AUTH, createAuth } from './auth.js';
import { createMailer, MAILER, type Mailer } from './mailer.js';
import { ProvisioningService } from './provisioning.service.js';
import { SessionGuard } from './session.guard.js';

@Global()
@Module({
  providers: [
    ProvisioningService,
    { provide: MAILER, useFactory: createMailer, inject: [CONFIG, LOGGER] },
    {
      provide: AUTH,
      useFactory: (
        config: ApiConfig,
        db: Database,
        mailer: Mailer,
        provisioning: ProvisioningService,
        audit: AuditLog,
        logger: Logger,
      ) => createAuth({ config, db, mailer, provisioning, audit, logger }),
      inject: [CONFIG, DATABASE, MAILER, ProvisioningService, AuditLog, LOGGER],
    },
    { provide: APP_GUARD, useClass: SessionGuard },
  ],
  exports: [AUTH],
})
export class AuthModule {}
