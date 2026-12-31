import type { ComponentProps, ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { FormBar } from '@/components/form/form-bar';
import { SetupSteps } from './SetupSteps';

/** Around every step of Add Tracker. `actions` are the buttons in the bar. */
export function SetupFrame({
  step,
  actions,
  children,
}: {
  step: ComponentProps<typeof SetupSteps>['current'];
  actions: ReactNode;
  children: ReactNode;
}) {
  const { t } = useTranslation('trackers');
  return (
    <div className="@container flex flex-col wide:gap-3">
      <FormBar to="/trackers" list={t('title')} title={t('add')}>
        {actions}
      </FormBar>
      <div className="grid items-start gap-3 p-3 wide:p-0 @min-[861px]:grid-cols-[280px_minmax(0,1fr)]">
        <SetupSteps current={step} />
        <div className="flex min-w-0 flex-col gap-3">{children}</div>
      </div>
    </div>
  );
}
