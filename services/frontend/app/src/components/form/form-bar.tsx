import type { ReactNode } from 'react';
import { Link } from '@tanstack/react-router';
import { ArrowLeftIcon, ChevronRightIcon } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';

/** The way back and the title above a form. Its buttons stay in view. */
export function FormBar({
  to,
  list,
  title,
  children,
}: {
  /** The list that the form belongs to, and its name. */
  to: '/trackers' | '/vehicles' | '/drivers' | '/depots';
  list: string;
  title: string;
  children?: ReactNode;
}) {
  const { t } = useTranslation();
  return (
    <>
      <nav aria-label={t('form.breadcrumb')} className="caption bg-card px-4 pt-2 wide:bg-transparent wide:p-0">
        <ol className="flex min-w-0 items-center gap-1 whitespace-nowrap text-muted-foreground">
          <li className="flex items-center gap-1">
            <Link
              to={to}
              search={true}
              className="rounded-[2px] py-1 outline-offset-2 outline-ring hover:text-(--link) hover:underline focus-visible:outline-2 wide:py-0.5"
            >
              {list}
            </Link>
            <ChevronRightIcon aria-hidden className="size-3.5" strokeWidth={1.75} />
          </li>
          <li className="truncate text-foreground" aria-current="page">
            {title}
          </li>
        </ol>
      </nav>
      {/* -top-4 is the padding of <main>, where the page would show above the bar. */}
      <div className="sticky top-0 z-10 flex min-h-17 items-center gap-3 border-b bg-card px-4 py-3 wide:-top-4 wide:min-h-13 wide:rounded-xl wide:border wide:p-2">
        <Button variant="ghost" size="icon" asChild>
          <Link to={to} search={true} aria-label={t('form.backTo', { list })}>
            <ArrowLeftIcon aria-hidden className="size-5.5" strokeWidth={1.75} />
          </Link>
        </Button>
        <h2 className="panel-title min-w-0 flex-1 truncate">{title}</h2>
        <Button variant="secondary" className="hidden wide:inline-flex" asChild>
          <Link to={to} search={true}>
            {t('form.cancel')}
          </Link>
        </Button>
        {children}
      </div>
    </>
  );
}
