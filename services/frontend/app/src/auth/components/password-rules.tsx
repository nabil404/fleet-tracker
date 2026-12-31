import { CircleCheckIcon, CircleDotIcon } from 'lucide-react';
import { PASSWORD_MIN_LENGTH, PASSWORD_RULES } from '@tracker/types/password';
import type { PasswordRuleCode } from '@tracker/types/password';
import { cn } from 'cn';

const texts: Record<PasswordRuleCode, string> = {
  MIN_LENGTH: `At least ${PASSWORD_MIN_LENGTH} characters`,
  MISSING_NUMBER: 'One number',
  MISSING_SYMBOL: 'One symbol',
};

export function PasswordRules({ password }: { password: string }) {
  return (
    <ul aria-label="Password rules" className="flex flex-col gap-1">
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
            {texts[code]}
            {met && <span className="sr-only">, done</span>}
          </li>
        );
      })}
    </ul>
  );
}
