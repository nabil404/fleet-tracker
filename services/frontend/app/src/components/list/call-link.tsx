import type { ReactNode } from 'react';
import { cn } from 'cn';
import { useTranslation } from 'react-i18next';
import { callLink } from '@/lib/phone-number';

/** Calls someone from a list. It lies above the button that opens the row. */
export function CallLink({
  name,
  phoneNumber,
  className,
  children = phoneNumber,
}: {
  name: string;
  phoneNumber: string;
  className?: string;
  children?: ReactNode;
}) {
  const { t } = useTranslation();
  return (
    <a
      href={callLink(phoneNumber)}
      aria-label={t('callLabel', { name, phone: phoneNumber })}
      className={cn('text-link relative z-1 whitespace-nowrap', className)}
    >
      {children}
    </a>
  );
}
