import { Link } from '@tanstack/react-router';
import { ChevronRightIcon } from 'lucide-react';
import { useTranslation } from 'react-i18next';

/** Where a page below a tab is, with the way back to that tab. */
export function Breadcrumb({
  to,
  name,
  here,
}: {
  /** Without it, the tab itself is open. */
  to?: '/trackers' | '/vehicles' | '/drivers' | '/depots' | '/users' | '/settings';
  /** The name of the tab. */
  name: string;
  here: string;
}) {
  const { t } = useTranslation();
  return (
    <nav aria-label={t('form.breadcrumb')} className="caption bg-card px-4 pt-2 wide:bg-transparent wide:p-0">
      <ol className="flex min-w-0 items-center gap-1 whitespace-nowrap text-muted-foreground">
        <li className="flex items-center gap-1">
          {to ? (
            <Link
              to={to}
              search={true}
              className="rounded-[2px] py-1 outline-offset-2 outline-ring hover:text-(--link) hover:underline focus-visible:outline-2 wide:py-0.5"
            >
              {name}
            </Link>
          ) : (
            <span className="py-1 wide:py-0.5">{name}</span>
          )}
          <ChevronRightIcon aria-hidden className="size-3.5" strokeWidth={1.75} />
        </li>
        <li className="truncate text-foreground" aria-current="page">
          {here}
        </li>
      </ol>
    </nav>
  );
}
