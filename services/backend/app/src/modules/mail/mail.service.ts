import { Inject, Injectable, Logger } from '@nestjs/common';
import { createTransport, type Transporter } from 'nodemailer';
import { CONFIG, type AppConfig } from '@/config/config';
import type { MailContent } from './templates';

export type MailMessage = MailContent & { to: string };

/** What the auth code depends on, so a test can read the mail instead. */
export interface Mailer {
  /**
   * Sends without waiting. A failure is logged and never thrown, because the time
   * or status of an answer must not show whether an email address has an account.
   */
  dispatch(message: MailMessage | Promise<MailMessage>): void;
}

@Injectable()
export class MailService implements Mailer {
  private readonly logger = new Logger(MailService.name);
  private readonly transport: Transporter;
  private readonly from: string;
  private readonly sending = new Set<Promise<void>>();
  private failed = 0;

  constructor(@Inject(CONFIG) config: Pick<AppConfig, 'smtpUrl' | 'mailFrom'>) {
    this.transport = createTransport(config.smtpUrl);
    this.from = config.mailFrom;
  }

  dispatch(message: MailMessage | Promise<MailMessage>): void {
    const sent = this.send(message).finally(() => this.sending.delete(sent));
    this.sending.add(sent);
  }

  /** Waits for mail that is still being sent. Returns how many could not be, ever. */
  async finish(): Promise<{ failed: number }> {
    await Promise.all(this.sending);
    return { failed: this.failed };
  }

  private async send(message: MailMessage | Promise<MailMessage>): Promise<void> {
    let name = 'an email';
    try {
      const mail = await message;
      // The body holds a link that opens an account, so it must not reach the logs.
      name = `"${mail.subject}" to @${mail.to.split('@').at(-1)}`;
      await this.transport.sendMail({ from: this.from, ...mail });
    } catch (error) {
      this.failed += 1;
      this.logger.error(`Could not send ${name}: ${(error as Error).message}`);
    }
  }

  async onApplicationShutdown(): Promise<void> {
    await this.finish();
  }
}
