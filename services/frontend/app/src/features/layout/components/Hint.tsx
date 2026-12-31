import type { ComponentProps, ReactElement } from 'react';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';

/** Shows what an icon button does. The button still needs its own `aria-label`. */
export function Hint({
  label,
  side = 'bottom',
  children,
}: {
  label: string;
  side?: ComponentProps<typeof TooltipContent>['side'];
  children: ReactElement;
}) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>{children}</TooltipTrigger>
      <TooltipContent side={side}>{label}</TooltipContent>
    </Tooltip>
  );
}
