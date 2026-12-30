import { getQueueToken } from '@nestjs/bullmq';
import { NestFactory } from '@nestjs/core';
import { WsAdapter } from '@nestjs/platform-ws';
import type { Queue } from 'bullmq';
import { ApiModule } from './api.module.js';
import { mountBullBoard } from './modules/bull-board/bull-board.js';
import { CONFIG, type AppConfig } from './config/config.js';
import { CATCHUP_QUEUE } from './modules/catchup/catchup.processor.js';
import { TELEMETRY_QUEUE } from './modules/telemetry/telemetry-queue.js';

const app = await NestFactory.create(ApiModule);
const config = app.get<AppConfig>(CONFIG);
app.useWebSocketAdapter(new WsAdapter(app));
mountBullBoard(
  app,
  [TELEMETRY_QUEUE, CATCHUP_QUEUE].map((name) => app.get<Queue>(getQueueToken(name))),
  config.bullBoardLogin,
);
app.enableShutdownHooks();
// Only this Mac can connect. There is no user login until milestone 3.
await app.listen(config.apiPort, '127.0.0.1');
