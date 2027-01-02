import { useController, type Control } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { DriverPhoto } from '@/components/driver-photo';
import { FileButton } from '@/components/form/file-button';
import { Panel } from '@/components/panel';
import { Button } from '@/components/ui/button';
import { usePhotoField } from '@/hooks/use-photo-field';
import type { DriverForm } from '../lib/driver-form';

/** The photo goes to the API on Save, like the other fields. `saved` is the one there is. */
export function PhotoField({
  control,
  saved,
}: {
  control: Control<DriverForm, unknown, unknown>;
  saved: string | null;
}) {
  const { t } = useTranslation('drivers');
  const { field } = useController({ control, name: 'photo' });
  const { url, pick, remove } = usePhotoField(field.value, field.onChange, saved);

  return (
    <Panel aria-label={t('form.photo')} className="flex flex-wrap items-center gap-4 p-4 wide:p-5">
      <DriverPhoto url={url} className="size-18" />
      <div>
        <h3 className="panel-title">{t('form.photo')}</h3>
        <p className="caption text-muted-foreground">{t('form.photoIntro')}</p>
      </div>
      <div className="flex w-full gap-2 wide:ml-auto wide:w-auto">
        <FileButton label={t('form.photoLabel')} use="photo" onPick={pick}>
          {t(url ? 'form.replacePhoto' : 'form.choosePhoto')}
        </FileButton>
        {url && (
          <Button variant="secondary" onClick={remove}>
            {t('form.removePhoto')}
          </Button>
        )}
      </div>
    </Panel>
  );
}
