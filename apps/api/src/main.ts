import 'reflect-metadata';
import { createLogger } from '@sanvad/server';
import { loadApiConfig } from './config.js';
import { createApp } from './create-app.js';

const config = loadApiConfig(process.env);
const logger = createLogger({
  service: 'sanvad-api',
  level: config.logLevel,
  pretty: config.environment === 'development',
});
const app = await createApp(config, logger);
await app.listen(config.port, '0.0.0.0');
logger.info({ port: config.port, aiProvider: config.ai.provider }, 'API listening');
