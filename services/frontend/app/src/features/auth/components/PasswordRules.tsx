import { CircleCheckIcon, CircleDotIcon } from 'lucide-react';
import { PASSWORD_MIN_LENGTH, PASSWORD_RULES } from '@tracker/types/password';
import { cn } from 'cn';
import { useTranslation } from 'react-i18next';
import { passwordRuleKeys } from '@/i18n/status-keys';

export function PasswordRules({ password }: { password: string }) {
  const { t } = useTranslation('auth');
  return (
    <ul aria-label={t('passwordRules.title')} className="flex flex-col gap-1">
      {PASSWORD_RULES.map(({ code, test }) => {
        const met = test(password);
        const Icon = met ? CircleCheckIcon : CircleDotIcon;
        return (
          <li
            key={code}
            className={cn(
              'caption flex items-center gap-2',
              met ? 'text-success-ink' : 'text-muted-foreground',
            )}
          >
            <Icon aria-hidden className="size-4 shrink-0" />
            {t(passwordRuleKeys[code], { min: PASSWORD_MIN_LENGTH })}
            {met && <span className="sr-only">{t('passwordRules.met')}</span>}
          </li>
        );
      })}
    </ul>
  );
}
