import { readFileSync } from 'node:fs';
import { parseEnv } from 'node:util';
import { expand } from 'dotenv-expand';

// Replaces node --env-file, which does not fill in ${VARIABLES}.
// Variables already set in the shell still win.
const file = new URL('../../../../.env', import.meta.url);
const { error } = expand({
  parsed: parseEnv(readFileSync(file, 'utf8')) as Record<string, string>,
});
if (error) throw error;
