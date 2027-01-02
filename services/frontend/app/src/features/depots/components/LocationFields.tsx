import { useMemo, useRef, useState } from 'react';
import { LocateFixedIcon } from 'lucide-react';
import type { UseFormReturn } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { TextField } from '@/components/form/text-field';
import { Panel, PanelHead } from '@/components/panel';
import { Button } from '@/components/ui/button';
import { MapBoundary } from '@/lib/map/map-boundary';
import { depotForm, type DepotForm } from '../lib/depot-form';
import { DepotMap } from './DepotMap';

/** About a metre. */
const DECIMALS = 5;
const PIN = 'pin';
const DENIED = 1;

type Finding = 'idle' | 'finding' | 'found' | 'blocked' | 'failed';

/** Where the depot is: on the map, from this device, or typed as numbers. */
export function LocationFields({ form }: { form: UseFormReturn<DepotForm> }) {
  const { t } = useTranslation('depots');
  const { errors, isSubmitted } = form.formState;
  const [name, latitude, longitude] = form.watch(['name', 'latitude', 'longitude']);
  const [finding, setFinding] = useState<Finding>('idle');
  /** Goes up when the person places the pin themselves, so that a late answer is dropped. */
  const tries = useRef(0);

  const stopFinding = () => {
    tries.current += 1;
    setFinding('idle');
  };
  const setPlace = (place: { latitude: number; longitude: number }) => {
    const options = { shouldDirty: true, shouldValidate: isSubmitted };
    form.setValue('latitude', place.latitude.toFixed(DECIMALS), options);
    form.setValue('longitude', place.longitude.toFixed(DECIMALS), options);
  };
  const locate = () => {
    const attempt = ++tries.current;
    const answer = (result: Finding, coords?: GeolocationCoordinates) => {
      if (attempt !== tries.current) return;
      setFinding(result);
      if (coords) setPlace(coords);
    };
    if (!navigator.geolocation) return answer('failed');
    setFinding('finding');
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => answer('found', coords),
      ({ code }) => answer(code === DENIED ? 'blocked' : 'failed'),
      { enableHighAccuracy: true, timeout: 15_000 },
    );
  };

  const pins = useMemo(() => {
    const { latitude: lat, longitude: lng } = depotForm.shape;
    if (!lat.safeParse(latitude).success || !lng.safeParse(longitude).success) return [];
    return [{ id: PIN, name, latitude: Number(latitude), longitude: Number(longitude) }];
  }, [name, latitude, longitude]);

  return (
    <Panel aria-label={t('location')}>
      <PanelHead title={t('location')} note={t('form.tapMap')} />
      <div className="grid grid-cols-2 gap-4 px-4 pb-4 wide:px-5 wide:pt-1 wide:pb-5">
        <div className="col-span-2 overflow-hidden rounded-lg border border-input">
          <MapBoundary>
            <DepotMap
              label={t('placeMap')}
              pins={pins}
              chosen={PIN}
              onPlace={(place) => {
                stopFinding();
                setPlace(place);
              }}
            />
          </MapBoundary>
        </div>
        <div className="col-span-2 flex flex-col gap-1">
          <Button
            variant="secondary"
            className="w-full text-(--link)"
            busy={finding === 'finding'}
            onClick={locate}
          >
            {finding !== 'finding' && (
              <LocateFixedIcon aria-hidden className="size-5" strokeWidth={1.75} />
            )}
            {t(finding === 'finding' ? 'form.locating' : 'form.locate')}
          </Button>
          <div role="status" className="caption">
            {finding === 'found' && <p className="text-success-ink">{t('form.located')}</p>}
            {finding === 'blocked' && (
              <p className="text-destructive">{t('form.locationBlocked')}</p>
            )}
            {finding === 'failed' && <p className="text-destructive">{t('form.locationFailed')}</p>}
          </div>
        </div>
        <TextField
          label={t('form.latitude')}
          error={errors.latitude?.message}
          onInput={stopFinding}
          {...form.register('latitude')}
        />
        <TextField
          label={t('form.longitude')}
          error={errors.longitude?.message}
          onInput={stopFinding}
          {...form.register('longitude')}
        />
      </div>
    </Panel>
  );
}
