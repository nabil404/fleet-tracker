import { loadConfig, type AppConfig } from '../config/config';
import { createDatabase, type Database } from '../db/database';
import { createAuth, type Auth } from '../modules/auth/auth.config';
import { MailService } from '../modules/mail/mail.service';

type Tools = { db: Database; auth: Auth; mailer: MailService; settings: AppConfig['auth'] };

/** Gives a script what it needs, then waits for its mail and disconnects. */
export async function withTools(work: (tools: Tools) => Promise<void>): Promise<void> {
  const config = loadConfig(process.env);
  const db = createDatabase(config.databaseUrl);
  const mailer = new MailService(config);
  const settings = config.auth;
  try {
    await work({ db, mailer, settings, auth: createAuth({ db, mailer, settings }) });
  } finally {
    await mailer.finish();
    await db.$client.end();
  }
}
