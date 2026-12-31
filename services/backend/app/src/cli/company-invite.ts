import { parseArgs } from 'node:util';
import { z } from 'zod';
import { inviteTeammate } from '../modules/company/invite-teammate';
import { COMPANY_ROLES } from '../modules/company/roles';
import { withTools } from './tools';

const { values } = parseArgs({
  options: { slug: { type: 'string' }, email: { type: 'string' }, role: { type: 'string' } },
});
const input = z
  .object({ slug: z.string().min(1), email: z.email(), role: z.enum(COMPANY_ROLES) })
  .safeParse(values);

const problems = {
  'no-company': 'No company has this slug.',
  'no-owner': 'The company has no owner yet. Run company:create first.',
  'already-member': 'This person is already in the company.',
};

if (!input.success) {
  console.error(z.prettifyError(input.error));
  console.error(`Needs --slug, --email and --role (${COMPANY_ROLES.join(', ')})`);
  process.exitCode = 1;
} else {
  await withTools(async (tools) => {
    const result = await inviteTeammate(tools, input.data);
    const { failed } = await tools.mailer.finish();
    if (result === 'sent' && failed === 0) {
      console.log('The invitation was sent. It works for 7 days.');
      return;
    }
    console.error(
      result === 'sent'
        ? 'The invitation could not be sent. Check SMTP_URL and run this again.'
        : problems[result],
    );
    process.exitCode = 1;
  });
}
