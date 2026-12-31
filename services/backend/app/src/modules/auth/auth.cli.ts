import { drizzle } from 'drizzle-orm/node-postgres';
import * as schema from '@/db/schema';
import { createAuth } from './auth.config';

/** Only for `pnpm --filter backend db:auth-schema`, which never connects or sends mail. */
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
