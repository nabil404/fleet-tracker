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
import { ignitionText, speedText, updatedText } from './vehicle-text';

// MapLibre looks for its worker next to its own file, where Vite does not put it.
setWorkerUrl(workerUrl);

const DHAKA: [number, number] = [90.4125, 23.8103];
const STYLE_URL =
  import.meta.env.VITE_MAP_STYLE_URL || 'https://tiles.openfreemap.org/styles/liberty';

export function RealtimeMap({ vehicles }: { vehicles: PublicVehicle[] }) {
  const container = useRef<HTMLDivElement>(null);
  const map = useRef<MapLibre>(null);
  const markers = useRef(new Map<string, Marker>());
  const fitted = useRef(false);

  useEffect(() => {
    const current = new MapLibre({
      container: container.current!,
      style: STYLE_URL,
      center: DHAKA,
      zoom: 11,
    });
    current.addControl(new NavigationControl());
    const shown = markers.current;
    map.current = current;
    return () => {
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
        marker = new Marker({ color: '#1d4ed8' })
          .setLngLat(place)
          .setPopup(new Popup({ offset: 36 }))
          .addTo(map.current);
        markers.current.set(vehicle.vehicleId, marker);
      }
      marker.setLngLat(place);
      marker.getElement().setAttribute('aria-label', vehicle.vehicleName);
      marker.getPopup().setDOMContent(popupContent(vehicle));
    }

    // Only the first time, so the map never moves away from where the user is looking.
    if (!fitted.current && vehicles.length > 0) {
      const bounds = new LngLatBounds();
      for (const vehicle of vehicles) bounds.extend([vehicle.longitude, vehicle.latitude]);
      map.current.fitBounds(bounds, { padding: 80, maxZoom: 15, animate: false });
      fitted.current = true;
    }
  }, [vehicles]);

  return <div ref={container} className="h-full" />;
}

function popupContent(vehicle: PublicVehicle): HTMLElement {
  const content = document.createElement('div');
  const name = document.createElement('strong');
  name.textContent = vehicle.vehicleName;
  content.append(name);
  for (const text of [
    speedText(vehicle.speedKmh),
    updatedText(vehicle.fixTime),
    ignitionText(vehicle.ignition),
  ]) {
    const line = document.createElement('div');
    line.textContent = text;
    content.append(line);
  }
  return content;
}
