import { zodResolver } from '@hookform/resolvers/zod';
import { useForm, useWatch } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { PasswordField } from '@/components/form/password-field';
import { PasswordRules } from '@/components/form/password-rules';
import { Button } from '@/components/ui/button';
import { useDiscard } from '@/hooks/use-discard-check';
import { showRefusal } from '@/lib/fleet-problems';
import { showDone } from '@/lib/toast';
import { passwordForm, passwordInput, type PasswordForm as Values } from '../lib/password-form';
import { useChangePassword } from '../queries';
import { underRow, underRowButtons } from './SettingsRow';

export function PasswordForm({ onClose }: { onClose: () => void }) {
  const { t } = useTranslation(['settings', 'common']);
  const change = useChangePassword();
  const form = useForm({
    resolver: zodResolver(passwordForm),
    defaultValues: { password: '', newPassword: '', repeated: '' },
  });
  const { errors, isDirty } = form.formState;
  const newPassword = useWatch({ control: form.control, name: 'newPassword' });
  const { check, close } = useDiscard(isDirty, t('security.unsaved'));

  const save = form.handleSubmit(async ({ password, newPassword }) => {
    try {
      await change.mutateAsync({ currentPassword: password, newPassword });
      showDone(t('security.saved'));
      onClose();
    } catch (error) {
      showRefusal<Values>(error as Error, ['password', 'newPassword'], form.setError);
    }
  });

  return (
    <form noValidate onSubmit={save} className={underRow}>
      <p className="body text-muted-foreground">{t('security.intro')}</p>
      <PasswordField
        autoFocus
        label={t('security.current')}
        autoComplete="current-password"
        error={errors.password?.message}
        {...passwordInput}
        {...form.register('password')}
      />
      <PasswordField
        label={t('security.new')}
        autoComplete="new-password"
        error={errors.newPassword?.message}
        {...passwordInput}
        {...form.register('newPassword')}
      />
      <PasswordRules password={newPassword} />
      <PasswordField
        label={t('security.repeat')}
        autoComplete="new-password"
        error={errors.repeated?.message}
        {...passwordInput}
        {...form.register('repeated')}
      />
      <div className={underRowButtons}>
        <Button type="submit" busy={change.isPending}>
          {t(change.isPending ? 'common:form.saving' : 'security.save')}
        </Button>
        <Button variant="secondary" onClick={() => close(onClose)}>
          {t('common:form.cancel')}
        </Button>
      </div>
      {check}
    </form>
  );
}
