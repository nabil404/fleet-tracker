import { z } from 'zod';

export const CONFIG = Symbol('CONFIG');

const schema = z.object({
  DATABASE_URL: z.url(),
  REDIS_URL: z.url(),
  API_PORT: z.coerce.number().int().positive().default(3000),
  INGEST_SECRET: z.string().min(32),
  // Where the web app is opened. Email links go there, and an https address makes the
  // session cookie secure.
  APP_URL: z.url(),
  BETTER_AUTH_SECRET: z.string().min(32),
  SMTP_URL: z.url(),
  MAIL_FROM: z.string().min(1),
  WEB_ORIGINS: z
    .string()
    .transform((list) => list.split(',').map((origin) => origin.trim()))
    .pipe(z.array(z.url())),
  TRACCAR_URL: z.url(),
  TRACCAR_TOKEN: z.string().min(1),
  // Where phones send their positions. It goes into the setup code of each tracker.
  GPS_GATEWAY_PUBLIC_URL: z.url(),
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
    webOrigins: values.WEB_ORIGINS,
    auth: {
      appUrl: values.APP_URL.replace(/\/$/, ''),
      secret: values.BETTER_AUTH_SECRET,
      trustedOrigins: values.WEB_ORIGINS,
      rateLimit: true,
    },
    smtpUrl: values.SMTP_URL,
    mailFrom: values.MAIL_FROM,
    traccarUrl: values.TRACCAR_URL,
    traccarToken: values.TRACCAR_TOKEN,
    gpsGatewayPublicUrl: values.GPS_GATEWAY_PUBLIC_URL,
    bullBoardLogin: {
      username: values.BULL_BOARD_USERNAME,
      password: values.BULL_BOARD_PASSWORD,
    },
  };
}
