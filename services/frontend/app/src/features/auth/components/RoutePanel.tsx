import { useTranslation } from 'react-i18next';
import { TRUCK } from '@/lib/truck';
import type { Stop } from '../lib/stops';

export type RoutePanelProps = {
  stops: readonly Stop[];
  /** The index of the current stop. */
  at: number;
  tone?: Tone;
  note?: string;
};
type Tone = 'accent' | 'success' | 'warning' | 'danger';
type Point = readonly [number, number];
type Segment = readonly [number, number, number, number];

/** Without a glyph, the marker is the truck from the live map. */
const tones: Record<Tone, { fill: string; ink: string; glyph?: string }> = {
  accent: { fill: 'var(--primary)', ink: 'var(--link)' },
  success: { fill: 'var(--success)', ink: 'var(--success-ink)', glyph: 'M-6 0 L-2 4 L6 -4' },
  warning: { fill: 'var(--warning)', ink: 'var(--warning-ink)', glyph: 'M-3 -5 V5 M3 -5 V5' },
  danger: { fill: 'var(--danger)', ink: 'var(--destructive)', glyph: 'M0 -6 V1 M0 6 V6.1' },
};
const PAST_GLYPH = 'M-4 0 L-1 3 L4 -3';

// The city grid is turned 18 degrees around the centre of the panel.
const ANGLE = (-18 * Math.PI) / 180;
const turn = ([x, y]: Point): Point => [
  382 + x * Math.cos(ANGLE) - y * Math.sin(ANGLE),
  388 + x * Math.sin(ANGLE) + y * Math.cos(ANGLE),
];
const text = (point: Point) => turn(point).map((n) => n.toFixed(1)).join(' ');
const line = (points: readonly Point[]) => `M${points.map(text).join(' L')}`;
const roads = (segments: readonly Segment[]) =>
  segments.map(([x1, y1, x2, y2]) => line([[x1, y1], [x2, y2]])).join(' ');

// prettier-ignore
const STREETS = roads([
  [-700, -440, 700, -440], [-700, -290, 260, -290], [-420, -150, 700, -150], [-700, -75, -90, -75],
  [140, -75, 700, -75], [-700, 60, 30, 60], [260, 60, 700, 60], [-300, 185, 420, 185],
  [-700, 320, 700, 320], [-190, 390, 380, 390], [-700, 460, 700, 460], [-510, -700, -510, 700],
  [-420, -290, -420, 460], [-300, -700, -300, 700], [-190, -210, -190, 460], [-190, -700, -190, -290],
  [30, -700, 30, -210], [30, 0, 30, 700], [85, 120, 85, 320], [260, -440, 260, 700],
  [380, -700, 380, 0], [380, 120, 380, 700], [500, -700, 500, 700],
]);
// prettier-ignore
const AVENUES = roads([
  [-700, -210, 700, -210], [-700, 0, 700, 0], [-700, 120, 700, 120], [-700, 250, 700, 250],
  [-90, -700, -90, 700], [140, -700, 140, 700],
]);
// Hides the avenues under the route, whose corners are cut.
const COVER = line([[-300, 120], [-90, 120], [-90, 0], [140, 0], [140, -210]]);

// prettier-ignore
const WAY: readonly Point[] = [
  [-300, 120], [-104, 120], [-90, 106], [-90, 14], [-76, 0], [126, 0], [140, -14], [140, -210],
];
/** The distance along the route to each of its corners. */
const LEGS = WAY.reduce<number[]>((legs, [x, y], i) => {
  if (i === 0) return [0];
  const [px, py] = WAY[i - 1];
  return [...legs, legs[i - 1] + Math.hypot(x - px, y - py)];
}, []);
const END = LEGS[LEGS.length - 1];

/** The route from its start up to a distance. */
function routeTo(distance: number): Point[] {
  const next = LEGS.findIndex((leg) => leg > distance);
  if (next === -1) return [...WAY];
  const [px, py] = WAY[next - 1];
  const [x, y] = WAY[next];
  const part = (distance - LEGS[next - 1]) / (LEGS[next] - LEGS[next - 1]);
  return [...WAY.slice(0, next), [px + (x - px) * part, py + (y - py) * part]];
}

/** The direction of travel at a distance, in degrees from north. */
function headingAt(distance: number): number {
  const next = LEGS.findIndex((leg) => leg > distance);
  const end = next === -1 ? WAY.length - 1 : next;
  const [[px, py], [x, y]] = [turn(WAY[end - 1]), turn(WAY[end])];
  return Math.round((Math.atan2(x - px, py - y) * 180) / Math.PI);
}

/** How far along the route each stop is. */
function distances(count: number): number[] {
  const middle = [LEGS[2] + 46, LEGS[6] + 90].slice(0, count - 2);
  return [0, ...middle, END];
}

const halo = { stroke: 'var(--map-ground)', strokeLinejoin: 'round', paintOrder: 'stroke' } as const;

function Truck({ transform }: { transform: string }) {
  return (
    <g transform={transform}>
      <path className="truck-body" d={TRUCK.body} />
      <path className="truck-windscreen" d={TRUCK.windscreen} />
      <path className="truck-ribs" d={TRUCK.ribs} />
    </g>
  );
}

export function RoutePanel({ stops, at, tone = 'accent', note: given }: RoutePanelProps) {
  const { t } = useTranslation('auth');
  const note = given ?? t('route.here');
  const marks = distances(stops.length);
  const current = tones[tone];
  const stripX = (i: number) => 30 + (306 * i) / (stops.length - 1);
  const look = (i: number) => {
    const now = i === at;
    const past = i < at;
    return {
      now,
      past,
      truck: now && !current.glyph,
      fill: now ? current.fill : past ? 'var(--primary)' : 'var(--map-ground)',
      stroke: now || past ? 'var(--map-ground)' : 'var(--input)',
      note: now ? note : past ? t('route.done') : i === at + 1 ? t('route.next') : '',
      noteInk: now ? current.ink : 'var(--muted-foreground)',
    };
  };

  return (
    <>
      <p className="sr-only">
        {t('route.progress', {
          step: at + 1,
          total: stops.length,
          stop: t(`stops.${stops[at]}`),
          note,
        })}
      </p>
      <svg
        aria-hidden
        viewBox="0 0 764 776"
        preserveAspectRatio="xMidYMid slice"
        className="absolute inset-0 hidden size-full wide:block"
        fill="none"
        strokeLinejoin="round"
      >
        <path d={STREETS} stroke="var(--map-road)" strokeWidth="2" opacity="0.75" />
        <path d={AVENUES} stroke="var(--map-road)" strokeWidth="7" />
        <path d={COVER} stroke="var(--map-ground)" strokeWidth="14" />
        <path d={line(WAY)} stroke="var(--map-ground)" strokeWidth="14" />
        <path
          d={line(WAY)}
          stroke="var(--input)"
          strokeWidth="4"
          strokeDasharray="2 10"
          strokeLinecap="round"
        />
        {at > 0 && (
          <path
            d={line(routeTo(marks[at]))}
            stroke="var(--primary)"
            strokeWidth="7"
            strokeLinecap="round"
          />
        )}
        {stops.map((name, i) => {
          const stop = look(i);
          const [x, y] = turn(routeTo(marks[i]).at(-1)!);
          const place = i === 0 ? { x: -10, y: 48 } : { x: 40, y: 0 };
          return (
            <g key={name} transform={`translate(${x.toFixed(1)} ${y.toFixed(1)})`}>
              {stop.now && (
                <circle
                  r="26"
                  fill={stop.fill}
                  opacity="0.22"
                  className="motion-safe:animate-pulse-stop"
                />
              )}
              {stop.truck ? (
                <Truck transform={`rotate(${headingAt(marks[i])})`} />
              ) : (
                <>
                  <circle
                    r={stop.now ? 15 : stop.past ? 11 : 8}
                    fill={stop.fill}
                    stroke={stop.stroke}
                    strokeWidth="4"
                  />
                  {(stop.now || stop.past) && (
                    <path
                      d={stop.now ? current.glyph : PAST_GLYPH}
                      stroke="var(--primary-foreground)"
                      strokeWidth="2.5"
                      strokeLinecap="round"
                    />
                  )}
                </>
              )}
              <text
                {...place}
                {...halo}
                strokeWidth="8"
                className="row-title font-condensed"
                fill={stop.now ? 'var(--foreground)' : 'var(--muted-foreground)'}
              >
                {t(`stops.${name}`)}
              </text>
              <text
                x={place.x}
                y={place.y + 20}
                {...halo}
                strokeWidth="8"
                className="caption font-condensed"
                fill={stop.noteInk}
              >
                {stop.note}
              </text>
            </g>
          );
        })}
      </svg>
      <svg
        aria-hidden
        viewBox="0 0 366 128"
        preserveAspectRatio="xMidYMid slice"
        className="absolute inset-0 size-full wide:hidden"
        fill="none"
        strokeLinecap="round"
      >
        <path
          d="M-60 24 L430 -20 M-60 118 L430 74 M40 -10 L64 140 M136 -10 L160 140 M214 -10 L238 140 M312 -10 L336 140"
          stroke="var(--map-road)"
          strokeWidth="2"
        />
        <path d="M30 50 H336" stroke="var(--input)" strokeWidth="4" strokeDasharray="2 10" />
        {at > 0 && <path d={`M30 50 H${stripX(at)}`} stroke="var(--primary)" strokeWidth="6" />}
        {stops.map((name, i) => {
          const stop = look(i);
          const last = i === stops.length - 1;
          const place = {
            x: i === 0 ? -10 : last ? 10 : 0,
            textAnchor: i === 0 ? 'start' : last ? 'end' : 'middle',
            strokeWidth: 6,
            ...halo,
          } as const;
          return (
            <g key={name} transform={`translate(${stripX(i)} 50)`}>
              {stop.truck ? (
                <Truck transform="rotate(90) scale(0.7)" />
              ) : (
                <circle
                  r={stop.now ? 10 : 7}
                  fill={stop.fill}
                  stroke={stop.stroke}
                  strokeWidth="3"
                />
              )}
              {stop.now && (
                <>
                  <text {...place} y="36" className="row-title font-condensed" fill="var(--foreground)">
                    {t(`stops.${name}`)}
                  </text>
                  <text {...place} y="56" className="caption font-condensed" fill={stop.noteInk}>
                    {note}
                  </text>
                </>
              )}
            </g>
          );
        })}
      </svg>
    </>
  );
}
