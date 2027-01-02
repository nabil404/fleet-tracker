import type { INestApplication } from '@nestjs/common';
import openapi from '../../../../../docs/contracts/openapi.json' with { type: 'json' };
import { testConfig } from '@test/utils/config';
import { resetDb, testDb } from '@test/utils/database';
import { signedIn, type Browser } from '@test/utils/people';
import { startApi } from '@test/utils/start-api';

const METHODS = ['get', 'post', 'put', 'patch', 'delete'] as const;
const routes = Object.entries(openapi.paths)
  .filter(([path]) => path.includes('{'))
  .flatMap(([path, operations]) =>
    METHODS.filter((method) => method in operations).map((method) => ({ method, path })),
  );

const db = testDb();
let app: INestApplication;
let ana: Browser;

beforeAll(async () => {
  await resetDb(db);
  app = await startApi(testConfig);
  ana = await signedIn(db, app, 'ana@example.com');
});
afterAll(async () => {
  await app.close();
  await db.$client.end();
});

// PostgreSQL refuses to compare a uuid with other text, which would be a 500.
it.each(routes)('$method $path refuses an ID that is not a uuid', async ({ method, path }) => {
  const url = path.replace('/api/v1', '').replaceAll(/\{\w+\}/g, 'not-a-uuid');
  const { status } = await ana[method](url);
  expect(status).toBeGreaterThanOrEqual(400);
  expect(status).toBeLessThan(500);
});
