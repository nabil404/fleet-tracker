import type { ComponentProps, ReactNode } from 'react';
import { EmptyPanel, Panel } from '@/components/panel';
import { problemText } from '@/lib/fleet-problems';
import { FormBar } from './form-bar';

/** Stands in for a form while its record loads, or says why there is none. */
export function FormPlaceholder({
  error,
  locked,
  skeleton,
  ...bar
}: {
  error: Error | null;
  locked?: string | false;
  /** What to show while it loads. */
  skeleton: ReactNode;
} & Omit<ComponentProps<typeof FormBar>, 'children'>) {
  const why = error ? problemText(error) : locked;
  if (!why) return skeleton;
  return (
    <div className="flex flex-col wide:gap-3">
      <FormBar {...bar} />
      <Panel className="m-3 wide:m-0">
        <EmptyPanel text={why} />
      </Panel>
    </div>
  );
}
