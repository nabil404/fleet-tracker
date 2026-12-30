// PreToolUse hook: stops Claude from reading .env files, which hold secrets.
// .env.example and similar templates stay readable.
import { readFileSync, realpathSync } from 'node:fs';

const ENV_FILE = /(?<![\w\\)\]])\.env(?![\w-])(?!\.(?:example|sample|template)\b)/i;

const { tool_input: input = {} } = JSON.parse(readFileSync(0, 'utf8'));
const { file_path: filePath, path, glob, command } = input;

const targets = [filePath, path, glob, command].filter((value) => typeof value === 'string');
for (const file of [filePath, path]) {
  // A link with another name can still lead to a .env file.
  try {
    if (file) targets.push(realpathSync(file));
  } catch {
    // The file does not exist, so there is nothing to read.
  }
}

if (targets.some((target) => ENV_FILE.test(target))) {
  console.error(
    'Blocked by .claude/hooks/block-env-read.mjs: .env holds secrets and must not be read. ' +
      'Read .env.example for the setting names, or ask the user. ' +
      'Shell commands that only mention the file are blocked too.',
  );
  process.exit(2);
}
