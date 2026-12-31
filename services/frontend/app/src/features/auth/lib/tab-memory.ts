import { z } from 'zod';

/**
 * What the auth screens tell each other. It stays in this tab, never in the address,
 * where an email would end up in the browser history and in server logs.
 */
const schemas = {
  /** Who was signed in here, for Session Timed Out. */
  account: z.object({ name: z.string(), email: z.string() }),
  /** Whether the session ends after 30 idle minutes. */
  idleTimeout: z.boolean(),
  /** Where a reset link was sent. */
  resetEmail: z.string(),
  /** When a locked account opens again, in milliseconds. */
  lockedUntil: z.number(),
};

type Memory = { [K in keyof typeof schemas]: z.infer<(typeof schemas)[K]> };

const key = (name: string) => `auth.${name}`;

export function remember<K extends keyof Memory>(name: K, value: Memory[K]): void {
  sessionStorage.setItem(key(name), JSON.stringify(value));
}

export function recall<K extends keyof Memory>(name: K): Memory[K] | undefined {
  const text = sessionStorage.getItem(key(name));
  return text === null ? undefined : (schemas[name].parse(JSON.parse(text)) as Memory[K]);
}

export function forget(...names: (keyof Memory)[]): void {
  for (const name of names) sessionStorage.removeItem(key(name));
}
