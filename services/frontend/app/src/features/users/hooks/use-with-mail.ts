import { useTranslation } from 'react-i18next';

/** Adds to a question that all admins get an email, as they do when it is about an admin. */
export function useWithMail(): (text: string, aboutAdmin: boolean) => string {
  const { t } = useTranslation('users');
  return (text, aboutAdmin) => (aboutAdmin ? `${text} ${t('mail')}` : text);
}
