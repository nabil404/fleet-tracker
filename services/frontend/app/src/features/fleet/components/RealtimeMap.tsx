import { useEffect, useRef } from 'react';
import { LngLatBounds, Marker, Popup, type Map as MapLibre } from 'maplibre-gl';
import type { DepotDetails } from '@tracker/types/depots';
import type { PublicVehicle } from '@tracker/types/realtime';
import { createMap } from '@/lib/map/create-map';
import { createDepotPin } from '@/lib/map/depot-pin';
import './map.css';
import {
  createVehicleElement,
  openPopupOnHover,
  updateVehicleElement,
} from '../lib/vehicle-marker';
import { ignitionText, speedText, updatedText } from '../lib/vehicle-text';

/** Further out than this, the names of nearby vehicles cover each other. */
const NAMES_FROM_ZOOM = 11;
/** A popup stands above the sign, not on it. */
const DEPOT_HEIGHT = 38;

/** Vehicles where they are now, and the company's depots under them. */
export function RealtimeMap({
  vehicles,
  depots,
}: {
  vehicles: PublicVehicle[];
  depots: DepotDetails[];
}) {
  const container = useRef<HTMLDivElement>(null);
  const map = useRef<MapLibre>(null);
  const markers = useRef(new Map<string, Marker>());
  /** What the view was moved to fit. They arrive one after the other. */
  const fitted = useRef({ vehicles: false, depots: false });
  /** The person has moved the map, so the view is theirs. */
  const moved = useRef(false);

  useEffect(() => {
    const element = container.current!;
    const { map: current, remove } = createMap(element);
    current.on('rotate', () => {
      element.style.setProperty('--map-bearing', `${current.getBearing()}deg`);
    });
    const showNames = () => {
      element.classList.toggle('is-far', current.getZoom() < NAMES_FROM_ZOOM);
    };
    showNames();
    current.on('zoom', showNames);
    // Only what a person does has an original event.
    current.on('movestart', ({ originalEvent }) => {
      if (originalEvent) moved.current = true;
    });
    const shown = markers.current;
    map.current = current;
    return () => {
      remove();
      shown.clear();
      fitted.current = { vehicles: false, depots: false };
      moved.current = false;
      map.current = null;
    };
  }, []);

  useEffect(() => {
    if (!map.current) return;
    const present = new Set(vehicles.map((vehicle) => vehicle.vehicleId));
    for (const [id, marker] of markers.current) {
      if (!present.has(id)) {
        marker.remove();
        markers.current.delete(id);
      }
    }

    for (const vehicle of vehicles) {
      const place: [number, number] = [vehicle.longitude, vehicle.latitude];
      let marker = markers.current.get(vehicle.vehicleId);
      if (!marker) {
        marker = new Marker({ element: createVehicleElement() })
          .setLngLat(place)
          .setPopup(new Popup({ offset: 24, closeButton: false }))
          .addTo(map.current);
        openPopupOnHover(marker);
        markers.current.set(vehicle.vehicleId, marker);
      }
      marker.setLngLat(place);
      updateVehicleElement(marker.getElement(), vehicle);
      marker.getPopup().setDOMContent(
        popupContent(vehicle.vehicleName, [
          speedText(vehicle.speedKmh),
          updatedText(vehicle.fixTime),
          ignitionText(vehicle.ignition),
        ]),
      );
    }
  }, [vehicles]);

  useEffect(() => {
    if (!map.current) return;
    const current = map.current;
    const pins = depots.map(({ name, address, location }) => {
      const element = createDepotPin('div');
      element.setAttribute('role', 'button');
      element.setAttribute('aria-label', name);
      const pin = new Marker({ element, anchor: 'bottom' })
        .setLngLat([location.longitude, location.latitude])
        .setPopup(
          new Popup({ offset: DEPOT_HEIGHT, closeButton: false }).setDOMContent(
            popupContent(name, [address]),
          ),
        )
        .addTo(current);
      openPopupOnHover(pin);
      return pin;
    });
    return () => pins.forEach((pin) => pin.remove());
  }, [depots]);

  // Only when something appears for the first time, and never away from where the person looks.
  useEffect(() => {
    const isNew =
      (vehicles.length > 0 && !fitted.current.vehicles) ||
      (depots.length > 0 && !fitted.current.depots);
    if (!map.current || moved.current || !isNew) return;
    const bounds = new LngLatBounds();
    for (const { longitude, latitude } of vehicles) bounds.extend([longitude, latitude]);
    for (const { location } of depots) bounds.extend([location.longitude, location.latitude]);
    map.current.fitBounds(bounds, {
      // Vehicle names are to the right of their markers.
      padding: { top: 80, bottom: 80, left: 80, right: 140 },
      maxZoom: 15,
      animate: false,
    });
    fitted.current = { vehicles: vehicles.length > 0, depots: depots.length > 0 };
  }, [vehicles, depots]);

  return <div ref={container} className="realtime-map h-full" />;
}

function popupContent(title: string, lines: string[]): HTMLElement {
  const content = document.createElement('div');
  const name = document.createElement('div');
  name.className = 'row-title';
  name.textContent = title;
  content.append(name);
  for (const text of lines) {
    const line = document.createElement('div');
    line.className = 'caption text-muted-foreground';
    line.textContent = text;
    content.append(line);
  }
  return content;
}
