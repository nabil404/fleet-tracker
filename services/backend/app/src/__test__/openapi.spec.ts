import { NestFactory } from '@nestjs/core';
import { ApiModule } from '../api.module.js';
import { configureApp } from '../configure-app.js';
import { createOpenApiDocument } from '../openapi.js';

const FILE = '../../../../../docs/contracts/openapi.json';

it('matches docs/contracts/openapi.json. If not, run pnpm --filter backend openapi:generate', async () => {
  // Preview mode reads the routes without connecting to PostgreSQL or Redis.
  const app = await NestFactory.create(ApiModule, { preview: true, logger: false });
  configureApp(app);
  const document = createOpenApiDocument(app);
  await expect(`${JSON.stringify(document, null, 2)}\n`).toMatchFileSnapshot(FILE);
});
