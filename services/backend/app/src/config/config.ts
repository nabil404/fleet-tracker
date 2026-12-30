import { z } from 'zod';

export const CONFIG = Symbol('CONFIG');

const schema = z.object({
  DATABASE_URL: z.url(),
  REDIS_URL: z.url(),
  API_PORT: z.coerce.number().int().positive().default(3000),
  INGEST_SECRET: z.string().min(32),
  DEMO_COMPANY_ID: z.string().min(1),
  WEB_ORIGINS: z
    .string()
    .transform((list) => list.split(',').map((origin) => origin.trim()))
    .pipe(z.array(z.url())),
  TRACCAR_URL: z.url(),
  TRACCAR_TOKEN: z.string().min(1),
  // HTTP Basic ends the username at the first colon.
  BULL_BOARD_USERNAME: z.string().regex(/^[^:]+$/, 'must not be empty or contain a colon'),
  BULL_BOARD_PASSWORD: z.string().min(1),
});

export type AppConfig = ReturnType<typeof loadConfig>;

export function loadConfig(env: NodeJS.ProcessEnv) {
  const result = schema.safeParse(env);
  if (!result.success) {
    const problems = result.error.issues.map(
      (issue) => `  ${issue.path.join('.')}: ${issue.message}`,
    );
    throw new Error(`Invalid environment:\n${problems.join('\n')}`);
  }
  const values = result.data;
  return {
    databaseUrl: values.DATABASE_URL,
    redisUrl: values.REDIS_URL,
    apiPort: values.API_PORT,
    ingestSecret: values.INGEST_SECRET,
    demoCompanyId: values.DEMO_COMPANY_ID,
    webOrigins: values.WEB_ORIGINS,
    traccarUrl: values.TRACCAR_URL,
    traccarToken: values.TRACCAR_TOKEN,
    bullBoardLogin: {
      username: values.BULL_BOARD_USERNAME,
      password: values.BULL_BOARD_PASSWORD,
    },
  };
}
