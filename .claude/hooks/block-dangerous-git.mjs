// PreToolUse hook: stops Claude from running git commands that destroy work
// or rewrite shared history. The user can still run them in a terminal.
import { readFileSync } from 'node:fs';

const GLOBAL_OPTIONS_WITH_VALUE = new Set(['-C', '-c', '--git-dir', '--work-tree', '--namespace']);

/** Each rule returns true when the arguments make the subcommand dangerous. */
const RULES = {
  push: ({ has, args }) =>
    !has('n', '--dry-run') &&
    (has('f', '--force', '--force-with-lease', '--mirror', '--prune') ||
      has('d', '--delete') ||
      // "+main" forces one branch, and ":main" deletes it.
      args.some((arg) => /^[+:]./.test(arg))),
  reset: ({ has }) => has('', '--hard', '--merge'),
  clean: ({ has }) => has('f', '--force') && !has('n', '--dry-run'),
  checkout: ({ has, args }) =>
    has('f', '--force') || args.includes('--') || args.some((arg) => /^(\.|:\/)/.test(arg)),
  switch: ({ has }) => has('fC', '--force', '--discard-changes', '--force-create'),
  restore: ({ has }) => !has('S', '--staged') || has('W', '--worktree'),
  branch: ({ has }) => has('Df', '--force'),
  stash: ({ args }) => ['drop', 'clear'].includes(args[0]),
  worktree: ({ has, args }) => args[0] === 'remove' && has('f', '--force'),
  reflog: ({ args }) => ['expire', 'delete'].includes(args[0]),
  gc: ({ has }) => has('', '--prune'),
  prune: ({ has }) => !has('n', '--dry-run'),
  'update-ref': ({ has }) => has('d', '--stdin'),
  'filter-branch': () => true,
  'filter-repo': () => true,
};

/** Splits a shell command into simple commands, and collects the text of nested ones. */
function parse(source) {
  // The body of a quoted heredoc is plain text, unless a shell reads it.
  const text = source.replace(
    /^(.*<<-?\s*(['"])(\w+)\2.*)\n[\s\S]*?\n\s*\3(?=\n|\)|$)/gm,
    (whole, line) => (/\b(ba|z)?sh\b/.test(line) ? whole : line),
  );
  const commands = [[]];
  const nested = [];
  let word = null;
  const endWord = () => {
    if (word !== null) commands.at(-1).push(word);
    word = null;
  };
  for (let i = 0; i < text.length; i++) {
    const char = text[i];
    if (char === '\\') {
      i++;
      if (text[i] !== '\n') word = (word ?? '') + (text[i] ?? '');
    } else if (char === "'" || char === '"') {
      let quoted = '';
      for (i++; i < text.length && text[i] !== char; i++) {
        if (char === '"' && text[i] === '\\') i++;
        quoted += text[i] ?? '';
      }
      // The shell runs $(...) and `...` inside double quotes.
      if (char === '"') {
        for (const [, a, b] of quoted.matchAll(/\$\(([\s\S]*)\)|`([^`]*)`/g)) nested.push(a ?? b);
      }
      word = (word ?? '') + quoted;
    } else if (/[;&|()`\n]/.test(char)) {
      endWord();
      commands.push([]);
    } else if (/\s/.test(char)) {
      endWord();
    } else {
      word = (word ?? '') + char;
    }
  }
  endWord();
  for (const words of commands) {
    // bash -c "..." and eval "..." run their argument.
    if (words.some((item) => /^(.*\/)?((ba|z)?sh|eval)$/.test(item))) {
      nested.push(...words.filter((item) => /\s/.test(item)));
    }
  }
  return { commands, nested };
}

function findDangerous(source) {
  const { commands, nested } = parse(source);
  for (const words of commands) {
    const start = words.findIndex((item) => /^(.*\/)?git$/.test(item));
    if (start === -1) continue;
    let i = start + 1;
    while (words[i]?.startsWith('-')) i += GLOBAL_OPTIONS_WITH_VALUE.has(words[i]) ? 2 : 1;
    const name = words[i];
    const args = words.slice(i + 1);
    const end = args.indexOf('--');
    const options = end === -1 ? args : args.slice(0, end);
    const has = (letters, ...longs) =>
      options.some((option) =>
        option.startsWith('--')
          ? longs.includes(option.split('=')[0])
          : /^-\w/.test(option) && [...letters].some((letter) => option.includes(letter)),
      );
    if (Object.hasOwn(RULES, name ?? '') && RULES[name]({ has, args })) {
      return words.slice(start).join(' ');
    }
  }
  for (const inner of nested) {
    const found = findDangerous(inner);
    if (found) return found;
  }
  return null;
}

const { tool_input: input = {} } = JSON.parse(readFileSync(0, 'utf8'));
const found = typeof input.command === 'string' ? findDangerous(input.command) : null;
if (found) {
  console.error(
    `Blocked by .claude/hooks/block-dangerous-git.mjs: "${found}" can destroy work or rewrite ` +
      'shared history. Do not look for another way to do it. Tell the user why it is needed, ' +
      'and let them run it.',
  );
  process.exit(2);
}
