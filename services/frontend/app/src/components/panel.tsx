import type { ComponentProps, ReactNode } from 'react';
import { cn } from 'cn';
import { toneText, type Tone } from '@/lib/tone';

export function Panel({ className, ...props }: ComponentProps<'section'>) {
  return <section className={cn('min-w-0 rounded-xl border bg-card', className)} {...props} />;
}

export function PanelHead({ title, note }: { title: string; note?: string }) {
  return (
    <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1 p-4 wide:px-5 wide:py-3">
      <h3 className="panel-title">{title}</h3>
      {note && <span className="caption text-muted-foreground">{note}</span>}
    </div>
  );
}

/** Stands in for a list with nothing in it. */
export function EmptyPanel({ text, children }: { text: string; children?: ReactNode }) {
  return (
    <div className="flex flex-col items-center gap-3 border-t border-divider px-5 py-8 text-center">
      <p className="body text-muted-foreground">{text}</p>
      {children}
    </div>
  );
}

const lineClass =
  'flex items-center justify-between gap-3 border-t border-divider px-5 py-3 first:border-t-0';

export type Fact = {
  name: string;
  value: ReactNode;
  tone?: Tone;
  /** Puts a long value on its own line. */
  below?: boolean;
};

export function Facts({ facts }: { facts: Fact[] }) {
  return (
    <dl className="body border-t border-divider">
      {facts.map(({ name, value, tone, below }) => (
        <div key={name} className={cn(lineClass, below && 'block')}>
          <dt className={cn('text-muted-foreground', below && 'caption')}>{name}</dt>
          <dd
            className={cn(
              'min-w-0 wrap-anywhere',
              !below && 'text-right',
              tone && toneText[tone],
            )}
          >
            {value}
          </dd>
        </div>
      ))}
    </dl>
  );
}

export function Lines({ children }: { children: ReactNode }) {
  return <ul className="body border-t border-divider">{children}</ul>;
}

export function Line({ children }: { children: ReactNode }) {
  return <li className={lineClass}>{children}</li>;
}
