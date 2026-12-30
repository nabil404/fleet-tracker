import type { INestApplication } from '@nestjs/common';
import { WsAdapter } from '@nestjs/platform-ws';
import { Test } from '@nestjs/testing';
import { ApiModule } from '@/api.module.js';
import { CONFIG, type AppConfig } from '@/config/config.js';

/** Starts the API on a free port. */
export async function startApi(config: AppConfig): Promise<INestApplication> {
  const module = await Test.createTestingModule({ imports: [ApiModule] })
    .overrideProvider(CONFIG)
    .useValue(config)
    .compile();
  const app = module.createNestApplication({ logger: false });
  app.useWebSocketAdapter(new WsAdapter(app));
  await app.listen(0, '127.0.0.1');
  return app;
}
