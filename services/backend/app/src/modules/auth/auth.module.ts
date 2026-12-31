import { AuthModule as BetterAuthModule } from '@thallesp/nestjs-better-auth';
import { CONFIG, type AppConfig } from '@/config/config';
import { DB, type Database } from '@/db/database';
import { MailModule } from '../mail/mail.module';
import { MailService } from '../mail/mail.service';
import { createAuth } from './auth.config';

/**
 * Serves Better Auth. It reads the raw body, so APP_OPTIONS turns off Nest's parser and
 * this module parses JSON for every other route.
 */
export const AuthModule = BetterAuthModule.forRootAsync({
  imports: [MailModule],
  inject: [DB, CONFIG, MailService],
  useFactory: (db: Database, config: AppConfig, mailer: MailService) => ({
    auth: createAuth({ db, settings: config.auth, mailer }),
    // The web app reaches the API through its own address, so no other origin needs it.
    disableTrustedOriginsCors: true,
  }),
  // SessionGuard replaces it.
  disableGlobalAuthGuard: true,
});
