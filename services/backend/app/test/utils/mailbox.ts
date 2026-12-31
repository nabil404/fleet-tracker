import type { Mailer, MailMessage } from '@/modules/mail/mail.service';

/** Keeps mail instead of sending it. */
export class Mailbox implements Mailer {
  readonly messages: MailMessage[] = [];

  dispatch(message: MailMessage | Promise<MailMessage>): void {
    void Promise.resolve(message).then((mail) => this.messages.push(mail));
  }

  /** Waits for the newest mail to an address and returns the link in it. */
  async linkTo(email: string): Promise<URL> {
    const mail = await vi.waitFor(() => {
      const found = this.messages.findLast(({ to }) => to === email);
      if (!found) throw new Error(`No mail to ${email}`);
      return found;
    });
    return new URL(/https?:\/\/\S+/.exec(mail.text)![0]);
  }

  clear(): void {
    this.messages.length = 0;
  }
}
