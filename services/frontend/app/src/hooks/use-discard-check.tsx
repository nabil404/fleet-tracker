import { useState, type ReactNode } from 'react';
import { useBlocker } from '@tanstack/react-router';
import { useTranslation } from 'react-i18next';
import { ConfirmPopup } from '@/components/form/confirm-popup';

/**
 * Asks before the person leaves a form with changes. Render what it returns. Going on after a
 * save needs `ignoreBlocker`.
 */
export const useDiscardCheck = (changed: boolean, text: string): ReactNode =>
  useDiscard(changed, text).check;

/**
 * The same for a form that closes without leaving the page. `close` asks first when there are
 * changes. `words` are for what is not a change, such as codes that show only once.
 */
export function useDiscard(
  changed: boolean,
  text: string,
  words?: { title: string; yes: string; no: string },
): { check: ReactNode; close: (done: () => void) => void } {
  const { t } = useTranslation();
  const [closing, setClosing] = useState<(() => void) | null>(null);
  const leaving = useBlocker({
    shouldBlockFn: () => changed,
    enableBeforeUnload: () => changed,
    withResolver: true,
  });
  const check = (
    <ConfirmPopup
      open={leaving.status === 'blocked' || !!closing}
      title={words?.title ?? t('discard.title')}
      text={text}
      yes={words?.yes ?? t('discard.yes')}
      no={words?.no ?? t('discard.no')}
      onYes={() => {
        setClosing(null);
        closing?.();
        leaving.proceed?.();
      }}
      onNo={() => {
        setClosing(null);
        leaving.reset?.();
      }}
    />
  );
  // A function of its own, because a state setter would call `done`.
  return { check, close: (done) => (changed ? setClosing(() => done) : done()) };
}
