import type { Page } from '@tracker/types/pagination';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { lastPage } from '../lib/last-page';

/** Shows nothing when everything fits on one page. */
export function Pager({
  pagination,
  onPick,
}: {
  pagination: Page<unknown>['pagination'];
  onPick: (page: number) => void;
}) {
  const { t } = useTranslation('trackers');
  const { page, limit, total } = pagination;
  const last = lastPage(pagination);
  if (last === 1) return null;
  return (
    <nav
      aria-label={t('pages.label')}
      className="flex items-center justify-between gap-3 border-t border-divider px-4 py-2 wide:px-5"
    >
      <span className="caption text-muted-foreground" aria-live="polite">
        {t('pages.range', {
          from: (page - 1) * limit + 1,
          to: Math.min(page * limit, total),
          total,
        })}
      </span>
      <div className="flex gap-2">
        <Button variant="secondary" disabled={page <= 1} onClick={() => onPick(page - 1)}>
          {t('pages.previous')}
        </Button>
        <Button variant="secondary" disabled={page >= last} onClick={() => onPick(page + 1)}>
          {t('pages.next')}
        </Button>
      </div>
    </nav>
  );
}
