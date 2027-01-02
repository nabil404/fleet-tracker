import type { ReactNode } from 'react';
import { Link } from '@tanstack/react-router';
import { ArrowLeftIcon } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Breadcrumb } from '@/components/breadcrumb';
import { Button } from '@/components/ui/button';

/** The way back and the title above a form. Its buttons stay in view. */
export function FormBar({
  to,
  list,
  title,
  children,
}: {
  /** The list that the form belongs to, and its name. */
  to: '/trackers' | '/vehicles' | '/drivers' | '/depots' | '/users';
  list: string;
  title: string;
  children?: ReactNode;
}) {
  const { t } = useTranslation();
  return (
    <>
      <Breadcrumb to={to} name={list} here={title} />
      <div className="sticky top-0 z-10 flex min-h-17 items-center gap-3 border-b bg-card px-4 py-3 wide:min-h-13 wide:rounded-xl wide:border wide:p-2 wide:bar-corners">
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
