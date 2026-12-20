import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { createLogger, loadBaseConfig, NestPinoLogger } from '@sanvad/server';
import { WorkerModule } from './worker.module.js';

const config = loadBaseConfig(process.env);
const logger = createLogger({
  service: 'sanvad-worker',
  level: config.logLevel,
  pretty: config.environment === 'development',
});
const app = await NestFactory.createApplicationContext(WorkerModule.forRoot(config, logger), {
  logger: new NestPinoLogger(logger),
  abortOnError: false,
});
app.enableShutdownHooks();
logger.info('Worker ready');
