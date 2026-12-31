import type { ReactNode } from 'react';
import { useBlocker } from '@tanstack/react-router';
import { useTranslation } from 'react-i18next';
import { ConfirmPopup } from '../components/ConfirmPopup';

/**
 * Asks before the person leaves a form with changes. Render what it returns. Going on after a
 * save needs `ignoreBlocker`.
 */
export function useDiscardCheck(changed: boolean, text: string): ReactNode {
  const { t } = useTranslation('trackers');
  const leaving = useBlocker({
    shouldBlockFn: () => changed,
    enableBeforeUnload: () => changed,
    withResolver: true,
  });
  return (
    <ConfirmPopup
      open={leaving.status === 'blocked'}
      title={t('discard.title')}
      text={text}
      yes={t('discard.yes')}
      no={t('discard.no')}
      onYes={() => leaving.proceed?.()}
      onNo={() => leaving.reset?.()}
    />
  );
}
