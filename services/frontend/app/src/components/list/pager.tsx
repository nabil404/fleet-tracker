import type { Page } from '@tracker/types/pagination';
import { ChevronLeftIcon, ChevronRightIcon } from 'lucide-react';
import { Trans, useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { lastPage } from '@/lib/last-page';
import { pageNumbers } from '@/lib/page-numbers';

/** What a list holds, for the words beside its pages. */
export type Things = 'trackers' | 'vehicles' | 'drivers' | 'depots' | 'users';

const stepClass = 'px-1 @max-[561px]/pages:size-11';

/**
 * The pages under a list, also when there is only one. With little room it shows "Page 2 of 24"
 * in place of the numbers.
 */
export function Pager({
  things,
  pagination,
  onPick,
}: {
  things: Things;
  pagination: Page<unknown>['pagination'];
  onPick: (page: number) => void;
}) {
  const { t } = useTranslation();
  const { page, limit, total } = pagination;
  const last = lastPage(pagination);
  return (
    <div className="@container/pages border-t border-divider">
      <nav
        aria-label={t('list.pages.label')}
        className="flex min-h-14 flex-wrap items-center justify-between gap-x-4 gap-y-2 py-2 pr-3 pl-5 @max-[561px]/pages:flex-nowrap @max-[561px]/pages:pr-1 @max-[561px]/pages:pl-4"
      >
        <span role="status" className="body text-sm whitespace-nowrap text-muted-foreground">
          <Trans
            t={t}
            i18nKey={`list.pages.range.${things}`}
            count={total}
            values={{ from: (page - 1) * limit + 1, to: Math.min(page * limit, total), total }}
            components={{ word: <span className="@max-[561px]/pages:hidden" /> }}
          />
        </span>
        <div className="flex items-center gap-1">
          <Button
            variant="ghost"
            size="icon"
            className={stepClass}
            aria-label={t('list.pages.previous')}
            disabled={page <= 1}
            onClick={() => onPick(page - 1)}
          >
            <ChevronLeftIcon aria-hidden className="size-5" strokeWidth={1.75} />
          </Button>
          <div className="flex items-center gap-1 @max-[561px]/pages:hidden">
            {pageNumbers(page, last).map((number, index) =>
              number === 'gap' ? (
                <span
                  key={`gap-${index}`}
                  aria-hidden
                  className="ui-label min-w-6 px-1 text-center text-muted-foreground"
                >
                  …
                </span>
              ) : (
                <Button
                  key={number}
                  variant={number === page ? 'default' : 'ghost'}
                  className="min-w-(--control-height) px-1 text-sm hover:aria-[current]:bg-primary"
                  aria-label={t('list.pages.page', { number })}
                  aria-current={number === page ? 'page' : undefined}
                  onClick={() => {
                    if (number !== page) onPick(number);
                  }}
                >
                  {number}
                </Button>
              ),
            )}
          </div>
          <span
            aria-hidden
            className="body hidden px-1 text-sm whitespace-nowrap @max-[561px]/pages:inline"
          >
            {t('list.pages.short', { page, last })}
          </span>
          <Button
            variant="ghost"
            size="icon"
            className={stepClass}
            aria-label={t('list.pages.next')}
            disabled={page >= last}
            onClick={() => onPick(page + 1)}
          >
            <ChevronRightIcon aria-hidden className="size-5" strokeWidth={1.75} />
          </Button>
        </div>
      </nav>
    </div>
  );
}
