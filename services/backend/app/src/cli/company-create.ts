import { parseArgs } from 'node:util';
import { z } from 'zod';
import { createCompany } from '../modules/company/create-company';
import { withTools } from './tools';

const { values } = parseArgs({
  options: {
    slug: { type: 'string' },
    name: { type: 'string' },
    email: { type: 'string' },
    'owner-name': { type: 'string' },
  },
});
const input = z
  .object({
    slug: z.string().regex(/^[a-z0-9-]+$/, 'use small letters, numbers and hyphens'),
    name: z.string().trim().min(1),
    email: z.email(),
    'owner-name': z.string().trim().min(1),
  })
  .safeParse(values);

if (!input.success) {
  console.error(z.prettifyError(input.error));
  console.error('Needs --slug, --name, --email and --owner-name');
  process.exitCode = 1;
} else {
  const { slug, name, email, 'owner-name': ownerName } = input.data;
  await withTools(async (tools) => {
    const created = await createCompany(tools, { slug, name, ownerEmail: email, ownerName });
    if (created === 'has-owner') {
      console.error('Somebody else owns this company. Nothing changed.');
      process.exitCode = 1;
      return;
    }
    console.log(`${name} is ready.`);
    if (!created.linkSent) {
      console.log('The owner already has a password and can sign in.');
    } else if ((await tools.mailer.finish()).failed === 0) {
      console.log('The owner was sent a link to choose a password. It works for 30 minutes.');
    } else {
      console.error('The link could not be sent. Check SMTP_URL and run this again.');
      process.exitCode = 1;
    }
  });
}
