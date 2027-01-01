import { inviteTeammate } from '../modules/company/invite-teammate';
import { personOptions } from './person-options';
import { withTools } from './tools';

const problems = {
  'no-company': 'No company has this slug.',
  'no-owner': 'The company has no owner yet. Run company:create first.',
  'no-depot': 'The company has no depot with this name.',
  'already-member': 'This person is already in the company. Use company:set-role.',
};

const person = personOptions();
if (person) {
  await withTools(async (tools) => {
    const result = await inviteTeammate(tools, person);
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
