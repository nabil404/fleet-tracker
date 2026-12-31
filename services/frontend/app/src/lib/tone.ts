/** What a colour says about a status. */
export type Tone = 'success' | 'warning' | 'danger' | 'accent' | 'muted';

/** The colour of a text that has a tone. */
export const toneText: Record<Tone, string> = {
  success: 'text-success-ink',
  warning: 'text-warning-ink',
  danger: 'text-destructive',
  accent: 'text-(--link)',
  muted: 'text-muted-foreground',
};
