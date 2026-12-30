import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { ApiModule } from '@/api.module.js';
import { CONFIG, type AppConfig } from '@/config/config.js';
import { configureApp } from '@/configure-app.js';

/** Starts the API on a free port. */
export async function startApi(config: AppConfig): Promise<INestApplication> {
  const module = await Test.createTestingModule({ imports: [ApiModule] })
    .overrideProvider(CONFIG)
    .useValue(config)
    .compile();
  const app = module.createNestApplication({ logger: false });
  configureApp(app);
  await app.listen(0, '127.0.0.1');
  return app;
}
