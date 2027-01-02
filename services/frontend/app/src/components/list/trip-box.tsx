import type { ReactNode } from 'react';
import { Link } from '@tanstack/react-router';
import type { Trip } from '@tracker/types/trips';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { useNow } from '@/hooks/use-now';
import { departureText, timeText } from '@/lib/trip-text';
import { DetailsBox } from './details-panel';

/** The current or next trip in a row's details. */
export function TripBox({
  trip,
  who,
  canPlan,
  children,
}: {
  trip: Trip | null;
  /** The other half of the trip: its driver, or its vehicle. */
  who: string | undefined;
  /** Whether the person can start a new trip with this vehicle or driver. */
  canPlan: boolean;
  /** Between the trip and its buttons, such as a call. */
  children?: ReactNode;
}) {
  const { t } = useTranslation();
  const now = useNow();
  const onTheRoad = trip?.stage === 'onTheRoad';
  return (
    <DetailsBox>
      {trip ? (
        <>
          <span className="caption text-muted-foreground">
            {t(onTheRoad ? 'trip.now' : 'trip.nextTrip')}
          </span>
          <div>
            <p className="row-title wrap-anywhere">{t('trip.path', trip)}</p>
            <p className="caption text-muted-foreground">
              {t('trip.line', {
                who,
                when: onTheRoad
                  ? t('trip.due', { time: timeText(trip.dueAt, now) })
                  : departureText(trip.departsAt, now),
              })}
            </p>
          </div>
        </>
      ) : (
        <span className="body text-muted-foreground">{t('trip.nonePlanned')}</span>
      )}
      {children}
      {/* TODO: open this trip, or a new one filled in, once Transit is built. */}
      {trip && (
        <Button variant="secondary" asChild>
          <Link to="/transit">{t('trip.open')}</Link>
        </Button>
      )}
      {canPlan && (
        <Button variant="secondary" asChild>
          <Link to="/transit">{t('trip.new')}</Link>
        </Button>
      )}
    </DetailsBox>
  );
}
