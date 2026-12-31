import { Logger } from '@nestjs/common';
import { MailService, type MailMessage } from '../mail.service';

const sendMail = vi.hoisted(() => vi.fn());
vi.mock('nodemailer', () => ({ createTransport: () => ({ sendMail }) }));

const mail: MailMessage = {
  to: 'ana@example.com',
  subject: 'Reset',
  text: 'https://app.example/secret-link',
  html: '<p>secret-link</p>',
};
const service = () => new MailService({ smtpUrl: 'smtp://unused', mailFrom: 'App <a@b.example>' });
const later = <T>(value: T) => new Promise<T>((resolve) => setTimeout(() => resolve(value), 20));

beforeEach(() => {
  sendMail.mockReset();
});

it('waits for mail that is still being written', async () => {
  const mailer = service();
  mailer.dispatch(later(mail));
  expect(await mailer.finish()).toEqual({ failed: 0 });
  expect(sendMail).toHaveBeenCalledWith({ from: 'App <a@b.example>', ...mail });
});

it('counts and logs a failure without the address or the link', async () => {
  const log = vi.spyOn(Logger.prototype, 'error').mockImplementation(() => {});
  sendMail.mockRejectedValue(new Error('Connection refused'));
  const mailer = service();
  mailer.dispatch(mail);
  expect(await mailer.finish()).toEqual({ failed: 1 });
  const logged = String(log.mock.calls[0][0]);
  expect(logged).toContain('Connection refused');
  expect(logged).not.toMatch(/ana@|secret-link/);
});
