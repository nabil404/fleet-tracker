import { createElement } from 'react';
import { Trash2Icon } from 'lucide-react';
import { toast } from 'sonner';
import i18n from '@/i18n';

const closeAfter = 5_000;

export const showDone = (text: string) => toast.success(text, { duration: closeAfter });

export const showFailed = (text: string) => toast.error(text, { duration: 2 * closeAfter });

/** Stays longer, so that there is time to undo. */
export const showRemoved = (text: string, onUndo: () => void) =>
  toast(text, {
    duration: 2 * closeAfter,
    icon: createElement(Trash2Icon, {
      className: 'size-5.5 text-muted-foreground',
      strokeWidth: 1.75,
    }),
    action: { label: i18n.t('common:undo'), onClick: onUndo },
  });
