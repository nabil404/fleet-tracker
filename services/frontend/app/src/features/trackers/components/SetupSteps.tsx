import { cn } from 'cn';
import { CheckIcon } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Panel } from '@/components/panel';
import type { SetupStep } from '../lib/search';

const STEPS = ['phone', 'app', 'signal', 'vehicle'] as const satisfies readonly (
  | 'phone'
  | SetupStep
)[];

/** Where the person is in Add Tracker. A phone names only the current step. */
export function SetupSteps({ current }: { current: (typeof STEPS)[number] }) {
  const { t } = useTranslation('trackers');
  const at = STEPS.indexOf(current);
  return (
    <Panel aria-label={t('steps.label')}>
      <ol className="flex items-center gap-2 p-4 wide:flex-col wide:items-stretch wide:gap-5 wide:p-5">
        {STEPS.map((step, index) => {
          const now = index === at;
          const done = index < at;
          return (
            <li
              key={step}
              aria-current={now ? 'step' : undefined}
              className="flex items-center gap-3 wide:items-start"
            >
              <span
                className={cn(
                  'ui-label grid size-7 shrink-0 place-items-center rounded-full border border-input',
                  now && 'border-primary bg-primary text-primary-foreground',
                  done && 'border-success text-success-ink',
                )}
              >
                {done ? <CheckIcon aria-hidden className="size-4" strokeWidth={1.75} /> : index + 1}
              </span>
              <span className={cn('flex-col wide:flex', now ? 'flex' : 'sr-only wide:not-sr-only')}>
                <span className={cn('row-title', !now && 'text-muted-foreground')}>
                  {t(`steps.${step}.title`)}
                </span>
                <span className="caption hidden text-muted-foreground wide:block">
                  {t(`steps.${step}.text`)}
                </span>
              </span>
            </li>
          );
        })}
      </ol>
    </Panel>
  );
}
