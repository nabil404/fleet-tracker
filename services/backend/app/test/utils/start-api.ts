import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { ApiModule } from '@/api.module';
import { CONFIG, type AppConfig } from '@/config/config';
import { APP_OPTIONS, configureApp } from '@/configure-app';
import { MailService } from '@/modules/mail/mail.service';
import { Mailbox } from './mailbox';

/** Starts the API on a free port. Its mail goes to app.get(MailService), a Mailbox. */
export async function startApi(config: AppConfig): Promise<INestApplication> {
  const module = await Test.createTestingModule({ imports: [ApiModule] })
    .overrideProvider(CONFIG)
    .useValue(config)
    .overrideProvider(MailService)
    .useValue(new Mailbox())
    .compile();
  const app = module.createNestApplication({ ...APP_OPTIONS, logger: false });
  configureApp(app);
  await app.listen(0, '127.0.0.1');
  return app;
}
