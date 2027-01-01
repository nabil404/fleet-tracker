import { parseArgs } from 'node:util';
import { z } from 'zod';
import { personAccessSchema } from '../modules/company/person-access';
import { INVITED_ROLES } from '../modules/company/roles';

/** Reads --slug, --email, --role and --depot, or explains them and returns undefined. */
export function personOptions(): z.infer<typeof personAccessSchema> | undefined {
  const text = { type: 'string' } as const;
  const { values } = parseArgs({ options: { slug: text, email: text, role: text, depot: text } });
  const { data, error } = personAccessSchema.safeParse(values);
  if (error) {
    console.error(z.prettifyError(error));
    console.error(`Needs --slug, --email and --role (${INVITED_ROLES.join(', ')}).`);
    console.error('--depot "North Depot" limits a manager or dispatcher to that depot.');
    process.exitCode = 1;
  }
  return data;
}
