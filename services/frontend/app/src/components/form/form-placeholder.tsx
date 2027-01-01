import type { ComponentProps } from 'react';
import { useTranslation } from 'react-i18next';
import { EmptyPanel, Panel } from '@/components/panel';
import { problemText } from '@/lib/fleet-problems';
import { FormBar } from './form-bar';

/** Stands in for a form while its record loads, or says why there is none. */
export function FormPlaceholder({
  error,
  locked,
  ...bar
}: { error: Error | null; locked?: string | false } & Omit<
  ComponentProps<typeof FormBar>,
  'children'
>) {
  const { t } = useTranslation();
  return (
    <div className="flex flex-col wide:gap-3">
      <FormBar {...bar} />
      <Panel className="m-3 wide:m-0">
        <EmptyPanel text={error ? problemText(error) : locked || t('loading')} />
      </Panel>
    </div>
  );
}
