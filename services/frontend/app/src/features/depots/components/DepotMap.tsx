import { useEffect, useRef } from 'react';
import { LngLatBounds, Marker, type Map as MapLibre } from 'maplibre-gl';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { createMap } from '@/lib/map/create-map';
import { createDepotPin } from '@/lib/map/depot-pin';

export type DepotPin = {
  id: string;
  name: string;
  latitude: number;
  longitude: number;
};

/** Close enough to see the streets around a depot. */
const NEAR = 15;
/** The part of the map after which the name goes to the left of its pin. */
const RIGHT_SIDE = 0.6;

const SMALL = 480;

const placeOf = ({ longitude, latitude }: DepotPin): [number, number] => [longitude, latitude];

/**
 * Shows depots as pins, or with `onPlace` lets the person put one pin somewhere. It brings
 * MapLibre, so only a page that loads on its own may use it.
 */
export function DepotMap({
  label,
  pins,
  chosen,
  onOpen,
  onPlace,
}: {
  label: string;
  pins: DepotPin[];
  /** The id of the pin that stands out. */
  chosen: string | undefined;
  onOpen?: (id: string) => void;
  onPlace?: (place: { latitude: number; longitude: number }) => void;
}) {
  const { t } = useTranslation('depots');
  const container = useRef<HTMLDivElement>(null);
  const map = useRef<MapLibre>(null);
  const markers = useRef(new Map<string, Marker>());
  /** The person has put the pin somewhere, so the view is theirs. */
  const placed = useRef(false);
  const handlers = useRef({ onOpen, onPlace });
  useEffect(() => {
    handlers.current = { onOpen, onPlace };
  });

  useEffect(() => {
    const { map: current, remove } = createMap(container.current!);
    const shown = markers.current;
    current.on('click', ({ lngLat }) => {
      if (!handlers.current.onPlace) return;
      placed.current = true;
      const { lng, lat } = lngLat.wrap();
      handlers.current.onPlace({ latitude: lat, longitude: lng });
    });
    current.on('move', () => turnNames(current, shown));
    foldCredits(current);
    map.current = current;
    return () => {
      remove();
      shown.clear();
      map.current = null;
    };
  }, []);

  useEffect(() => {
    const current = map.current;
    if (!current) return;
    const present = new Set(pins.map(({ id }) => id));
    for (const [id, marker] of markers.current) {
      if (present.has(id)) continue;
      marker.remove();
      markers.current.delete(id);
    }
    for (const pin of pins) {
      let marker = markers.current.get(pin.id);
      if (!marker) {
        const element = createDepotPin(onOpen ? 'button' : 'div');
        element.classList.toggle('is-still', !onOpen);
        element.addEventListener('click', () => handlers.current.onOpen?.(pin.id));
        marker = new Marker({ element, anchor: 'bottom' }).setLngLat(placeOf(pin)).addTo(current);
        markers.current.set(pin.id, marker);
      }
      marker.setLngLat(placeOf(pin));
      const element = marker.getElement();
      element.classList.toggle('is-chosen', pin.id === chosen);
      element.querySelector('.depot-name')!.textContent = pin.name;
      if (onOpen) {
        element.setAttribute('aria-label', t('show', { name: pin.name }));
        element.setAttribute('aria-pressed', String(pin.id === chosen));
      }
    }
    turnNames(current, markers.current);
  }, [pins, chosen, onOpen, t]);

  // The view changes only for other depots. A pin that the person places stays where they tapped.
  const ids = pins.map(({ id }) => id).join();
  const latest = useRef(pins);
  useEffect(() => {
    latest.current = pins;
  });
  useEffect(() => {
    if (!map.current || placed.current || latest.current.length === 0) return;
    const bounds = new LngLatBounds();
    for (const pin of latest.current) bounds.extend(placeOf(pin));
    map.current.fitBounds(bounds, {
      // Pins stand above their place, and the zoom buttons are on the right.
      padding: { top: 64, bottom: 40, left: 48, right: 72 },
      maxZoom: NEAR,
      animate: false,
    });
  }, [ids]);

  // Only when it would be out of sight.
  const target = pins.find(({ id }) => id === chosen);
  const [longitude, latitude] = target ? placeOf(target) : [undefined, undefined];
  useEffect(() => {
    if (!map.current || longitude === undefined || latitude === undefined) return;
    const place: [number, number] = [longitude, latitude];
    if (map.current.getBounds().contains(place)) return;
    map.current.easeTo({ center: place, zoom: Math.max(map.current.getZoom(), NEAR) });
  }, [longitude, latitude]);

  return (
    <div className="relative">
      <section ref={container} aria-label={label} className="aspect-4/3 w-full" />
      {onPlace && (
        <Button
          variant="secondary"
          className="absolute top-2 left-2 z-10 not-focus:sr-only"
          onClick={() => {
            placed.current = true;
            const { lng, lat } = map.current!.getCenter().wrap();
            onPlace({ latitude: lat, longitude: lng });
          }}
        >
          {t('form.place')}
        </Button>
      )}
    </div>
  );
}

function turnNames(map: MapLibre, markers: Map<string, Marker>): void {
  const width = map.getContainer().clientWidth;
  for (const marker of markers.values()) {
    const right = map.project(marker.getLngLat()).x > width * RIGHT_SIDE;
    marker.getElement().classList.toggle('is-left', right);
  }
}

/** On a small map the open credits cover the pins. Their button opens them again. */
function foldCredits(map: MapLibre): void {
  if (map.getContainer().clientWidth > SMALL) return;
  // MapLibre opens them once, when it learns whom to credit.
  const fold = () => {
    const credits = map.getContainer().querySelector('.maplibregl-compact-show');
    if (!credits) return;
    credits.classList.remove('maplibregl-compact-show');
    credits.removeAttribute('open');
    map.off('sourcedata', fold);
  };
  map.on('sourcedata', fold);
}
