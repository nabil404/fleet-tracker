import { useEffect, useRef } from 'react';
import {
  LngLatBounds,
  Map as MapLibre,
  Marker,
  NavigationControl,
  Popup,
  setWorkerUrl,
} from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url';
import type { PublicVehicle } from '@tracker/types/realtime';
import { onThemeChange } from '@/lib/theme';
import './map.css';
import { mapStyle } from '../lib/map-style';
import {
  createVehicleElement,
  openPopupOnHover,
  updateVehicleElement,
} from '../lib/vehicle-marker';
import { ignitionText, speedText, updatedText } from '../lib/vehicle-text';

// MapLibre looks for its worker next to its own file, where Vite does not put it.
setWorkerUrl(workerUrl);

const DHAKA: [number, number] = [90.4125, 23.8103];
/** Further out than this, the names of nearby vehicles cover each other. */
const NAMES_FROM_ZOOM = 11;

export function RealtimeMap({ vehicles }: { vehicles: PublicVehicle[] }) {
  const container = useRef<HTMLDivElement>(null);
  const map = useRef<MapLibre>(null);
  const markers = useRef(new Map<string, Marker>());
  const fitted = useRef(false);

  useEffect(() => {
    const element = container.current!;
    const current = new MapLibre({
      container: element,
      style: mapStyle(),
      center: DHAKA,
      zoom: 11,
    });
    current.addControl(new NavigationControl());
    current.on('rotate', () => {
      element.style.setProperty('--map-bearing', `${current.getBearing()}deg`);
    });
    const showNames = () => {
      element.classList.toggle('is-far', current.getZoom() < NAMES_FROM_ZOOM);
    };
    showNames();
    current.on('zoom', showNames);
    const stopWatching = onThemeChange(() => current.setStyle(mapStyle()));
    const shown = markers.current;
    map.current = current;
    return () => {
      stopWatching();
      current.remove();
      shown.clear();
      fitted.current = false;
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
      marker.getPopup().setDOMContent(popupContent(vehicle));
    }

    // Only the first time, so the map never moves away from where the user is looking.
    if (!fitted.current && vehicles.length > 0) {
      const bounds = new LngLatBounds();
      for (const vehicle of vehicles) bounds.extend([vehicle.longitude, vehicle.latitude]);
      map.current.fitBounds(bounds, {
        // Vehicle names are to the right of their markers.
        padding: { top: 80, bottom: 80, left: 80, right: 140 },
        maxZoom: 15,
        animate: false,
      });
      fitted.current = true;
    }
  }, [vehicles]);

  return <div ref={container} className="h-full" />;
}

function popupContent(vehicle: PublicVehicle): HTMLElement {
  const content = document.createElement('div');
  const name = document.createElement('div');
  name.className = 'row-title';
  name.textContent = vehicle.vehicleName;
  content.append(name);
  for (const text of [
    speedText(vehicle.speedKmh),
    updatedText(vehicle.fixTime),
    ignitionText(vehicle.ignition),
  ]) {
    const line = document.createElement('div');
    line.className = 'caption text-muted-foreground';
    line.textContent = text;
    content.append(line);
  }
  return content;
}
