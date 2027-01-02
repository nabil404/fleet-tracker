import { useState } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { useNavigate } from '@tanstack/react-router';
import { useForm, useWatch } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { z } from 'zod';
import { ConfirmPopup } from '@/components/form/confirm-popup';
import { FormBar } from '@/components/form/form-bar';
import { FormColumns, FormNote } from '@/components/form/form-page';
import { FormPicker } from '@/components/form/form-picker';
import { PasswordField } from '@/components/form/password-field';
import { FieldGrid } from '@/components/form/text-field';
import { Line, Lines, Panel, PanelHead } from '@/components/panel';
import { Button } from '@/components/ui/button';
import { useRefreshMe } from '@/features/auth';
import { useDiscardCheck } from '@/hooks/use-discard-check';
import type { Choice } from '@/lib/choices';
import { showRefusal } from '@/lib/fleet-problems';
import { showDone } from '@/lib/toast';
import { problem } from '../lib/user-form';
import { newOwnersQuery, useMakeOwner } from '../queries';

const FORM = 'transfer';
const transferForm = z.object({
  newOwner: z.custom<Choice | null>().refine((choice) => !!choice, problem('newOwner')),
  password: z.string().min(1, problem('password')),
});
type TransferForm = z.input<typeof transferForm>;

/** Only the owner gets here. They stay an admin afterwards. */
export function TransferPage() {
  const { t } = useTranslation('users');
  const navigate = useNavigate();
  const refreshMe = useRefreshMe();
  const makeOwner = useMakeOwner();
  const form = useForm<TransferForm>({
    resolver: zodResolver(transferForm),
    defaultValues: { newOwner: null, password: '' },
  });
  const { errors, isDirty } = form.formState;
  const name = useWatch({ control: form.control, name: 'newOwner' })?.label;
  const [asking, setAsking] = useState(false);
  const discardCheck = useDiscardCheck(isDirty, t('discard.transfer'));

  async function transfer() {
    setAsking(false);
    const { newOwner, password } = form.getValues();
    if (!newOwner) return;
    try {
      const owner = await makeOwner.mutateAsync({ id: newOwner.id, password });
      showDone(t('done.owner', { name: owner.name }));
      // First, because this page is not for the person any more.
      await navigate({ to: '/users', search: {}, ignoreBlocker: true });
      await refreshMe();
    } catch (error) {
      showRefusal<TransferForm>(error as Error, ['password'], form.setError);
    }
  }

  const changes = [
    { title: name ?? t('transfer.newOwner'), text: t('transfer.them') },
    { title: t('transfer.you'), text: t('transfer.youText') },
    {
      title: t('transfer.undo'),
      text: name ? t('transfer.undoText', { name }) : t('transfer.undoTextNobody'),
    },
  ];
  return (
    <div className="flex flex-col wide:gap-3">
      <FormBar to="/users" list={t('title')} title={t('transfer.title')}>
        <Button type="submit" form={FORM} busy={makeOwner.isPending}>
          {t(makeOwner.isPending ? 'transfer.busy' : 'transfer.submit')}
        </Button>
      </FormBar>
      <FormNote errors={errors} />
      <form id={FORM} noValidate onSubmit={form.handleSubmit(() => setAsking(true))}>
        <FormColumns
          busy={makeOwner.isPending}
          left={
            <Panel aria-label={t('transfer.newOwner')}>
              <PanelHead title={t('transfer.newOwner')} note={t('transfer.intro')} />
              <FieldGrid>
                <FormPicker
                  control={form.control}
                  name="newOwner"
                  label={t('transfer.admin')}
                  none={t('transfer.choose')}
                  query={newOwnersQuery}
                />
                <PasswordField
                  label={t('transfer.password')}
                  autoComplete="current-password"
                  error={errors.password?.message}
                  {...form.register('password')}
                />
              </FieldGrid>
            </Panel>
          }
          right={
            <Panel aria-label={t('transfer.changes')}>
              <PanelHead title={t('transfer.changes')} />
              <Lines>
                {changes.map(({ title, text }) => (
                  <Line key={title}>
                    <div className="min-w-0">
                      <div className="row-title">{title}</div>
                      <div className="caption text-muted-foreground">{text}</div>
                    </div>
                  </Line>
                ))}
              </Lines>
            </Panel>
          }
        />
      </form>
      <ConfirmPopup
        open={asking}
        title={t('transfer.askTitle', { name })}
        text={t('transfer.askText', { name })}
        yes={t('transfer.title')}
        no={t('transfer.no')}
        onYes={() => void transfer()}
        onNo={() => setAsking(false)}
      />
      {discardCheck}
    </div>
  );
}
