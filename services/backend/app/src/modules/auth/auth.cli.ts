import { drizzle } from 'drizzle-orm/node-postgres';
import * as schema from '@/db/schema';
import { createAuth } from './auth.config';

/** For `pnpm --filter backend db:auth-schema` and unit tests. Never connects or sends mail. */
export const auth = createAuth({
  db: drizzle.mock({ schema }) as unknown as Parameters<typeof createAuth>[0]['db'],
  settings: {
    appUrl: 'http://localhost:5173',
    secret: 'only-used-to-generate-the-schema-file',
    trustedOrigins: [],
    rateLimit: false,
  },
  mailer: { dispatch: () => {} },
});
