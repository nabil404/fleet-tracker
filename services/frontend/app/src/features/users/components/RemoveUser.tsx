import { useState } from 'react';
import { isAdmin } from '@tracker/types/access';
import type { User } from '@tracker/types/users';
import { useTranslation } from 'react-i18next';
import { ConfirmPopup } from '@/components/form/confirm-popup';
import { Button } from '@/components/ui/button';
import { showProblem } from '@/lib/fleet-problems';
import { useWithMail } from '../hooks/use-with-mail';
import { isInvited } from '../lib/rights';
import { useRemoveUser } from '../queries';

/** Removes a member or cancels an invitation, after a question. */
export function RemoveUser({ user, onRemoved }: { user: User; onRemoved: () => void }) {
  const { t } = useTranslation(['users', 'common']);
  const withMail = useWithMail();
  const [asking, setAsking] = useState(false);
  const remove = useRemoveUser(user);
  const { name, role } = user;
  const invited = isInvited(user);
  const kind = invited ? 'cancel' : 'remove';
  return (
    <>
      <Button
        variant="secondary"
        className="text-destructive"
        disabled={remove.isPending}
        onClick={() => setAsking(true)}
      >
        {t(`${kind}.button`)}
      </Button>
      <ConfirmPopup
        open={asking}
        title={t(`${kind}.title`, { name })}
        text={withMail(t(`${kind}.text`, { name }), isAdmin(role))}
        yes={t(`${kind}.button`)}
        no={invited ? t('cancel.no') : t('common:form.cancel')}
        onYes={() => {
          setAsking(false);
          remove.mutate(undefined, { onSuccess: onRemoved, onError: showProblem });
        }}
        onNo={() => setAsking(false)}
      />
    </>
  );
}
