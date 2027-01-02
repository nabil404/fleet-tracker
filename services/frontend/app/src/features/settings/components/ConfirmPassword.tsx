import { zodResolver } from '@hookform/resolvers/zod';
import { useForm } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { z } from 'zod';
import { PasswordField } from '@/components/form/password-field';
import { Button } from '@/components/ui/button';
import { showRefusal } from '@/lib/fleet-problems';
import { currentPassword, passwordInput } from '../lib/password-form';
import { underRow, underRowButtons } from './SettingsRow';

const schema = z.object({ password: currentPassword });

/** Asks for the password before a change to how the person signs in. */
export function ConfirmPassword({
  title,
  text,
  yes,
  destructive = false,
  onYes,
  onClose,
}: {
  title: string;
  text: string;
  yes: string;
  destructive?: boolean;
  /** Makes the change. When it fails, the form says why. */
  onYes: (password: string) => Promise<void>;
  onClose: () => void;
}) {
  const { t } = useTranslation(['settings', 'common']);
  const form = useForm({ resolver: zodResolver(schema), defaultValues: { password: '' } });
  const { errors, isSubmitting } = form.formState;
  const submit = form.handleSubmit(async ({ password }) => {
    try {
      await onYes(password);
    } catch (error) {
      showRefusal(error as Error, ['password'], form.setError);
    }
  });
  return (
    <form noValidate onSubmit={submit} className={underRow}>
      <div>
        <h4 className="row-title">{title}</h4>
        <p className="body text-muted-foreground">{text}</p>
      </div>
      <PasswordField
        autoFocus
        label={t('security.current')}
        autoComplete="current-password"
        error={errors.password?.message}
        {...passwordInput}
        {...form.register('password')}
      />
      <div className={underRowButtons}>
        <Button type="submit" variant={destructive ? 'destructive' : 'default'} disabled={isSubmitting}>
          {yes}
        </Button>
        <Button variant="secondary" onClick={onClose}>
          {t('common:form.cancel')}
        </Button>
      </div>
    </form>
  );
}
