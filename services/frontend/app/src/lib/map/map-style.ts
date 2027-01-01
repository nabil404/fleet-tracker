import type {
  DataDrivenPropertyValueSpecification,
  ExpressionSpecification,
  FilterSpecification,
  LayerSpecification,
  StyleSpecification,
} from 'maplibre-gl';

/** A TileJSON address whose tiles follow the OpenMapTiles schema. */
const TILES_URL = import.meta.env.VITE_MAP_TILES_URL || 'https://tiles.openfreemap.org/planet';

type Size = DataDrivenPropertyValueSpecification<number>;
type Paint = { color: string; halo: string };

// The style has no `glyphs`, so MapLibre draws labels with the page's fonts, and waits for them
// to load. It takes the weight and slant from the first name.
const CONDENSED = ['Barlow Semi Condensed', 'Roboto Condensed', 'Arial Narrow', 'Arial'];
const MEDIUM = ['Barlow Semi Condensed Medium', ...CONDENSED];
const ITALIC = ['Barlow Semi Condensed Medium Italic', ...CONDENSED];
const NAME: ExpressionSpecification = [
  'coalesce',
  ['get', 'name:en'],
  ['get', 'name:latin'],
  ['get', 'name'],
];

/** A size that grows as the map zooms in, through each pair of `zoom, size` stops. */
const grow = (...stops: number[]): Size =>
  ['interpolate', ['exponential', 1.5], ['zoom'], ...stops] as unknown as Size;
const classIn = (...classes: string[]): FilterSpecification => [
  'match',
  ['get', 'class'],
  classes,
  true,
  false,
];

function fill(id: string, from: string, color: string, filter?: FilterSpecification) {
  return {
    id,
    type: 'fill',
    source: 'map',
    'source-layer': from,
    ...(filter && { filter }),
    paint: { 'fill-color': color },
  } satisfies LayerSpecification;
}

function line(id: string, from: string, color: string, width: Size, filter?: FilterSpecification) {
  return {
    id,
    type: 'line',
    source: 'map',
    'source-layer': from,
    ...(filter && { filter }),
    layout: { 'line-cap': 'round', 'line-join': 'round' },
    paint: { 'line-color': color, 'line-width': width },
  } satisfies LayerSpecification;
}

function place(id: string, { color, halo }: Paint, size: Size, filter: FilterSpecification) {
  return {
    id,
    type: 'symbol',
    source: 'map',
    'source-layer': 'place',
    filter,
    layout: {
      'text-field': NAME,
      'text-font': MEDIUM,
      'text-size': size,
      'text-max-width': 8,
      'symbol-sort-key': ['coalesce', ['get', 'rank'], 99],
    },
    paint: { 'text-color': color, 'text-halo-color': halo, 'text-halo-width': 1.5 },
  } satisfies LayerSpecification;
}

/** The live map in the colours of index.css, for the theme now in use. */
export function mapStyle(): StyleSpecification {
  const page = getComputedStyle(document.documentElement);
  const token = (name: string) => page.getPropertyValue(name).trim();

  const road = token('--map-road');
  const water = token('--map-water');
  const halo = token('--map-ground');
  const strong = { color: token('--foreground'), halo };
  const quiet = { color: token('--muted-foreground'), halo };
  const quietText = {
    'text-color': quiet.color,
    'text-halo-color': halo,
    'text-halo-width': 1.5,
  };

  const waterName = (id: string, placement: 'line' | 'point', shapes: string[]) =>
    ({
      id,
      type: 'symbol',
      source: 'map',
      'source-layer': 'water_name',
      filter: ['match', ['geometry-type'], shapes, true, false],
      layout: {
        'symbol-placement': placement,
        'text-field': NAME,
        'text-font': ITALIC,
        'text-size': 12,
        'text-max-width': 6,
      },
      paint: { ...quietText, 'text-halo-color': water },
    }) satisfies LayerSpecification;

  return {
    version: 8,
    sources: { map: { type: 'vector', url: TILES_URL } },
    layers: [
      { id: 'ground', type: 'background', paint: { 'background-color': halo } },
      fill('wood', 'landcover', token('--map-park'), classIn('wood', 'grass')),
      fill('park', 'park', token('--map-park')),
      fill('water', 'water', water, ['!=', ['get', 'brunnel'], 'tunnel']),
      line('waterway', 'waterway', water, grow(8, 0.5, 14, 2, 18, 10), [
        '!=',
        ['get', 'brunnel'],
        'tunnel',
      ]),
      { ...fill('building', 'building', token('--map-building')), minzoom: 14 },
      line('runway', 'aeroway', road, grow(10, 1, 14, 12, 18, 80), classIn('runway')),
      line('taxiway', 'aeroway', road, grow(11, 0.5, 14, 3, 18, 20), classIn('taxiway')),
      {
        ...line('path', 'transportation', road, grow(14, 0.5, 18, 2), classIn('path')),
        minzoom: 14,
      },
      {
        ...line('rail', 'transportation', road, grow(11, 0.5, 18, 2), classIn('rail', 'transit')),
        minzoom: 11,
        layout: { 'line-cap': 'butt' },
        paint: { 'line-color': road, 'line-width': grow(11, 0.5, 18, 2), 'line-dasharray': [4, 3] },
      },
      {
        ...line(
          'street',
          'transportation',
          road,
          grow(12, 0.4, 14, 1, 16, 3, 18, 10),
          classIn('minor', 'service', 'track'),
        ),
        minzoom: 12,
      },
      line(
        'road',
        'transportation',
        road,
        grow(8, 0.4, 12, 1.4, 14, 3, 16, 7, 18, 20),
        classIn('secondary', 'tertiary'),
      ),
      line(
        'avenue',
        'transportation',
        road,
        grow(5, 0.5, 10, 1.6, 12, 3, 14, 5, 16, 11, 18, 28),
        classIn('motorway', 'trunk', 'primary'),
      ),
      {
        ...line('border', 'boundary', token('--input'), 1, [
          'all',
          ['==', ['get', 'admin_level'], 2],
          ['!=', ['get', 'maritime'], 1],
        ]),
        layout: { 'line-cap': 'butt' },
        paint: { 'line-color': token('--input'), 'line-width': 1, 'line-dasharray': [4, 3] },
      },
      {
        id: 'road-name',
        type: 'symbol',
        source: 'map',
        'source-layer': 'transportation_name',
        minzoom: 13,
        layout: {
          'symbol-placement': 'line',
          'text-field': NAME,
          'text-font': MEDIUM,
          'text-size': grow(13, 11, 18, 14),
        },
        paint: quietText,
      },
      waterName('river-name', 'line', ['LineString', 'MultiLineString']),
      waterName('lake-name', 'point', ['Point', 'MultiPoint']),
      {
        ...place('area-name', quiet, grow(11, 11, 16, 14), [
          'match',
          ['get', 'class'],
          ['continent', 'country', 'state', 'city', 'town'],
          false,
          true,
        ]),
        minzoom: 11,
      },
      { ...place('town-name', quiet, grow(7, 11, 14, 16), classIn('town')), minzoom: 7 },
      { ...place('city-name', strong, grow(4, 12, 12, 20), classIn('city')), maxzoom: 14 },
      { ...place('country-name', strong, grow(2, 11, 7, 17), classIn('country')), maxzoom: 8 },
    ],
  };
}
