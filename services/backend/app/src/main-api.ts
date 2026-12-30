import { getQueueToken } from '@nestjs/bullmq';
import { NestFactory } from '@nestjs/core';
import type { Queue } from 'bullmq';
import { ApiModule } from './api.module.js';
import { configureApp } from './configure-app.js';
import { serveOpenApi } from './openapi.js';
import { mountBullBoard } from './modules/bull-board/bull-board.js';
import { CONFIG, type AppConfig } from './config/config.js';
import { CATCHUP_QUEUE } from './modules/catchup/catchup.processor.js';
import { TELEMETRY_QUEUE } from './modules/telemetry/telemetry-queue.js';

const app = await NestFactory.create(ApiModule);
const config = app.get<AppConfig>(CONFIG);
configureApp(app);
mountBullBoard(
  app,
  [TELEMETRY_QUEUE, CATCHUP_QUEUE].map((name) => app.get<Queue>(getQueueToken(name))),
  config.bullBoardLogin,
);
// The page has no login.
if (process.env.NODE_ENV !== 'production') serveOpenApi(app);
app.enableShutdownHooks();
// Only this Mac can connect. There is no user login until milestone 3.
await app.listen(config.apiPort, '127.0.0.1');
