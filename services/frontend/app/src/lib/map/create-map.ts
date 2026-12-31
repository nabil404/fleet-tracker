import { Map as MapLibre, NavigationControl, setWorkerUrl, type MapOptions } from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url';
import { onThemeChange } from '../theme';
import './map.css';
import { mapStyle } from './map-style';

// MapLibre looks for its worker next to its own file, where Vite does not put it.
setWorkerUrl(workerUrl);

const DHAKA: [number, number] = [90.4125, 23.8103];

/**
 * A map in the app's colours that follows the theme, with zoom buttons. Only pages that load
 * on their own may import this, because it brings MapLibre. Call `remove` when the page closes.
 */
export function createMap(
  container: HTMLElement,
  options: Omit<MapOptions, 'container' | 'style'> = {},
): { map: MapLibre; remove: () => void } {
  const map = new MapLibre({ container, style: mapStyle(), center: DHAKA, zoom: 11, ...options });
  map.addControl(new NavigationControl());
  const stopWatching = onThemeChange(() => map.setStyle(mapStyle()));
  return {
    map,
    remove: () => {
      stopWatching();
      map.remove();
    },
  };
}
