import type { ReactNode } from 'react';
import { XIcon } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';

/** The box around a row's details, with what names the row at the top. */
export function DetailsPanel({
  label,
  head,
  children,
  onClose,
}: {
  label: string;
  head: ReactNode;
  children: ReactNode;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  return (
    <aside aria-label={label} className="min-w-0 rounded-xl border bg-card">
      <div className="flex items-start justify-between gap-3 px-5 pt-5 pb-3">
        {head}
        <Button
          variant="ghost"
          size="icon"
          className="ml-auto"
          aria-label={t('details.close')}
          onClick={onClose}
        >
          <XIcon aria-hidden className="size-5.5" strokeWidth={1.75} />
        </Button>
      </div>
      {children}
    </aside>
  );
}

/** A part of the details with fields or buttons. */
export function DetailsBox({ children }: { children: ReactNode }) {
  return <div className="flex flex-col gap-2 border-t border-divider px-5 py-4">{children}</div>;
}

/** Says why the buttons that change something are missing. */
export function LockNote({ children }: { children: ReactNode }) {
  return <p className="caption text-muted-foreground">{children}</p>;
}
