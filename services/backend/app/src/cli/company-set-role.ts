import { setRole } from '../modules/company/set-role';
import { personOptions } from './person-options';
import { withTools } from './tools';

const problems = {
  'no-company': 'No company has this slug.',
  'no-member': 'This person is not in the company. Use company:invite.',
  'is-owner': 'This person owns the company, so their role cannot change.',
  'no-depot': 'The company has no depot with this name.',
};

const person = personOptions();
if (person) {
  await withTools(async ({ db }) => {
    const result = await setRole(db, person);
    if (result === 'changed') {
      console.log(`${person.email} is now ${person.role} for ${person.depot ?? 'every depot'}.`);
      return;
    }
    console.error(problems[result]);
    process.exitCode = 1;
  });
}
