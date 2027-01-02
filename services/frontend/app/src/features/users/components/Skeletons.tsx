import { useTranslation } from 'react-i18next';
import { FormColumns } from '@/components/form/form-page';
import { FieldsSkeleton, FormSkeleton } from '@/components/form/form-skeleton';
import { ListSkeleton } from '@/components/list/list-skeleton';
import { LinesSkeleton, PanelHeadSkeleton } from '@/components/page-skeleton';
import { Panel } from '@/components/panel';
import { LIST } from '../lib/list-shape';
import { SHOW } from '../lib/search';

export function UserListSkeleton() {
  const { t } = useTranslation('users');
  return (
    <ListSkeleton
      name={t('title')}
      filters={2}
      add
      tabs={SHOW.length}
      opens="user"
      shape={LIST}
      heading={(id) => t(`columns.${id}`)}
    />
  );
}

/** Also for Transfer Ownership, which has the same two columns. */
export function UserFormSkeleton() {
  return (
    <FormSkeleton>
      <FormColumns
        left={
          <>
            <FieldsSkeleton title={70} fields={[64, 36, 92]} hintUnder={36} />
            <FieldsSkeleton title={130} fields={[30, 48]} hintUnder={30} />
          </>
        }
        right={
          <Panel>
            <PanelHeadSkeleton width={64} />
            <LinesSkeleton rows={4} />
          </Panel>
        }
      />
    </FormSkeleton>
  );
}
