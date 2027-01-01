import type { ReactNode } from 'react';
import { cn } from 'cn';
import { toneText, type Tone } from '@/lib/tone';

const dots: Record<Tone, string> = {
  success: 'bg-success',
  warning: 'bg-warning',
  danger: 'bg-danger',
  accent: 'bg-primary',
  muted: 'bg-muted-foreground',
};

/** A status, with a dot in its colour. */
export function StatusLabel({
  tone,
  className,
  children,
}: {
  tone: Tone;
  className?: string;
  children: ReactNode;
}) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-2 font-condensed font-medium whitespace-nowrap',
        toneText[tone],
        className,
      )}
    >
      <span aria-hidden className={cn('size-2 shrink-0 rounded-full', dots[tone])} />
      {children}
    </span>
  );
}
