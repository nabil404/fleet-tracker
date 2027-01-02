import { getRouteApi } from '@tanstack/react-router';
import { useTranslation } from 'react-i18next';

const route = getRouteApi('/_app');

/** The signed-in person, and the depots they may change in words. */
export function useProfile() {
  const { t } = useTranslation(['settings', 'common']);
  const me = route.useLoaderData();
  return {
    me,
    depotLabel: t(me.depots?.length === 1 ? 'profile.depot' : 'profile.depots'),
    depotNames: me.depots?.map(({ name }) => name).join(', ') ?? t('common:depotFilter.all'),
  };
}
