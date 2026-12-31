import { createInterface } from 'node:readline/promises';
import { Writable } from 'node:stream';
import { parseArgs } from 'node:util';
import { z } from 'zod';
import { enableTwoStep } from '../modules/auth/enable-two-step';
import { withTools } from './tools';

const { values } = parseArgs({ options: { email: { type: 'string' } } });
const email = z.email().safeParse(values.email);

const problems = {
  'already-enabled': 'Two-step sign-in is already on.',
  'wrong-password': 'The email or password is wrong, or the account is locked.',
  'wrong-code': 'The code is wrong. Two-step sign-in is still off, so run this again.',
};

if (!email.success) {
  console.error('Needs --email');
  process.exitCode = 1;
} else {
  await withTools(async ({ auth }) => {
    const person = { email: email.data, password: await ask('Password: ', { hidden: true }) };
    const result = await enableTwoStep(auth, person, ({ totpURI, backupCodes }) => {
      const secret = new URL(totpURI).searchParams.get('secret');
      console.log(`\nAdd this key to your authenticator app: ${secret}`);
      console.log(`Or open this link on your phone: ${totpURI}`);
      console.log('\nKeep these recovery codes somewhere safe. Each one works once:');
      console.log(backupCodes.map((code) => `  ${code}`).join('\n'));
      return ask('\nCode from the app: ');
    });
    if (result === 'enabled') {
      console.log('Two-step sign-in is on.');
    } else {
      console.error(problems[result]);
      process.exitCode = 1;
    }
  });
}

async function ask(question: string, { hidden = false } = {}): Promise<string> {
  process.stdout.write(question);
  const silent = new Writable({ write: (_chunk, _encoding, done) => done() });
  const prompt = createInterface({
    input: process.stdin,
    output: hidden ? silent : process.stdout,
    terminal: hidden && process.stdin.isTTY,
  });
  try {
    return (await prompt.question('')).trim();
  } finally {
    prompt.close();
    if (hidden) process.stdout.write('\n');
  }
}
