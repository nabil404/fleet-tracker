/** A path on this site, or undefined, so that a link cannot send people elsewhere. */
export function safeRedirect(value: unknown): string | undefined {
  if (typeof value !== 'string' || !/^\/(?![/\\])/.test(value)) return undefined;
  const base = 'http://this.site';
  return URL.canParse(value, base) && new URL(value, base).origin === base ? value : undefined;
}
