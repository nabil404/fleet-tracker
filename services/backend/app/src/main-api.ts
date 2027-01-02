import { getQueueToken } from '@nestjs/bullmq';
import { NestFactory } from '@nestjs/core';
import type { Queue } from 'bullmq';
import { ApiModule } from './api.module';
import { APP_OPTIONS, configureApp } from './configure-app';
import { serveOpenApi } from './openapi';
import { mountBullBoard } from './modules/bull-board/bull-board';
import { CONFIG, type AppConfig } from './config/config';
import { CATCHUP_QUEUE } from './modules/catchup/catchup.processor';
import { FILE_CLEANUP_QUEUE } from './modules/files/file-cleanup.processor';
import { TELEMETRY_QUEUE } from './modules/telemetry/telemetry-queue';

const app = await NestFactory.create(ApiModule, APP_OPTIONS);
const config = app.get<AppConfig>(CONFIG);
configureApp(app);
mountBullBoard(
  app,
  [TELEMETRY_QUEUE, CATCHUP_QUEUE, FILE_CLEANUP_QUEUE].map((name) =>
    app.get<Queue>(getQueueToken(name)),
  ),
  config.bullBoardLogin,
);
// The page has no login.
if (process.env.NODE_ENV !== 'production') await serveOpenApi(app);
app.enableShutdownHooks();
// Only this Mac can connect. The tunnel reaches the API through the web app.
await app.listen(config.apiPort, '127.0.0.1');
