import type { OpenAPIObject } from '@nestjs/swagger';
import { auth } from '../modules/auth/auth.cli';
import { withAuthRoutes } from '../openapi';

const ours: OpenAPIObject = {
  openapi: '3.1.0',
  info: { title: 'Tracker API', version: '0.0.1' },
  paths: { '/api/v1/me': {} },
  components: { schemas: { User: { type: 'object', description: 'Our own' } } },
};

it('adds the open routes of Better Auth, and leaves out the closed ones', async () => {
  const paths = Object.keys((await withAuthRoutes(ours, auth)).paths);
  expect(paths).toEqual(
    expect.arrayContaining([
      '/api/v1/me',
      '/api/v1/auth/sign-in/email',
      '/api/v1/auth/two-factor/enable',
      '/api/v1/auth/two-factor/verify-totp',
    ]),
  );
  expect(paths).not.toContain('/api/v1/auth/sign-up/email');
  expect(paths).not.toContain('/api/v1/auth/two-factor/generate-backup-codes');
});

it('keeps our schemas, and every reference leads to a schema', async () => {
  const document = await withAuthRoutes(ours, auth);
  const schemas = document.components?.schemas ?? {};
  expect(schemas.User).toEqual(ours.components?.schemas?.User);
  const references = JSON.stringify(document).matchAll(/"#\/components\/schemas\/(\w+)"/g);
  const names = [...new Set([...references].map(([, name]) => name))];
  expect(names).toContain('AuthUser');
  expect(Object.keys(schemas)).toEqual(expect.arrayContaining(names));
});

// Vite passes /api/v1 from the Cloudflare tunnel, so these would be public.
it.each(['/reference', '/open-api/generate-schema'])('keeps %s closed', async (path) => {
  const { status } = await auth.handler(new Request(`http://localhost:5173/api/v1/auth${path}`));
  expect(status).toBe(404);
});
