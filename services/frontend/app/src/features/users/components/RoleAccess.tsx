import { isAdmin, mayEdit, mayView, type Area } from '@tracker/types/access';
import type { CompanyRole } from '@tracker/types/company';
import { useTranslation } from 'react-i18next';
import { Facts } from '@/components/panel';

const AREAS = ['fleet', 'depots', 'reports', 'users', 'admins'] as const satisfies Area[];

/** What a role may see and change. */
export function RoleAccess({ role }: { role: CompanyRole }) {
  const { t } = useTranslation('users');
  const areas = AREAS.filter((area) => area !== 'admins' || isAdmin(role));
  return (
    <Facts
      facts={areas.map((area) => {
        const level = mayEdit(role, area) ? 'edit' : mayView(role, area) ? 'view' : 'none';
        return {
          name: t(`areas.${area}`),
          value: t(`levels.${level}`),
          tone: level === 'none' ? 'muted' : undefined,
        };
      })}
    />
  );
}
