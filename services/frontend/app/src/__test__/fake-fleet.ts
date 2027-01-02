import type { CompanyRole, Me } from '@tracker/types/company';
import type { Depot, DepotDetails } from '@tracker/types/depots';
import type { Driver, DriverTrip, DriverVehicle } from '@tracker/types/drivers';
import type { Tracker } from '@tracker/types/trackers';
import type { DrivenTrip, ListedTrip, Trip } from '@tracker/types/trips';
import type {
  DriverOfVehicle,
  Maintenance,
  Paper,
  PaperKind,
  VehicleDetails,
  VehicleTrip,
} from '@tracker/types/vehicles';

export const failed = (status: number, code: string, params = {}, fields = {}) =>
  Response.json({ error: { code, message: 'Not for people', params, fields } }, { status });

export const uuid = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;

/** A date so many days from now, such as 2027-05-31. */
export const inDays = (days: number) => {
  const date = new Date();
  date.setDate(date.getDate() + days);
  return [date.getFullYear(), date.getMonth() + 1, date.getDate()]
    .map((part) => String(part).padStart(2, '0'))
    .join('-');
};

export const depot = (n: number, values: Partial<DepotDetails> = {}): DepotDetails => ({
  id: uuid(n),
  name: `Depot ${n}`,
  address: `${n} Mill Road`,
  location: { latitude: Number((23.7 + n / 1000).toFixed(3)), longitude: 90.4 },
  vehicleCount: 0,
  driverCount: 0,
  ...values,
});

export const north = { id: uuid(1), name: 'Depot 1' };

export const driver = (n: number, values: Partial<Driver> = {}): Driver => ({
  id: uuid(100 + n),
  name: `Driver ${n}`,
  phoneNumber: `555-0${100 + n}`,
  emergencyContact: null,
  depot: north,
  license: { type: 'heavy', number: `DL-${n}`, expiresOn: inDays(400), status: 'valid' },
  photoUrl: null,
  duty: 'free',
  usualVehicle: null,
  trip: null,
  openTrips: 0,
  nextTripToday: null,
  ...values,
});

export const paper = (kind: PaperKind, values: Partial<Paper> = {}): Paper => ({
  kind,
  expiresOn: inDays(400),
  status: 'valid',
  hasFile: false,
  ...values,
});
const KINDS: PaperKind[] = ['registration', 'fitness', 'insurance', 'routePermit'];

export const vehicle = (n: number, values: Partial<VehicleDetails> = {}): VehicleDetails => ({
  id: uuid(200 + n),
  name: `TRK-${1000 + n}`,
  plate: `TA 11-${n}`,
  type: 'truck',
  model: 'Isuzu FVR',
  capacityTonnes: 10,
  depot: north,
  odometerKm: 41_000,
  nextServiceKm: 44_000,
  status: 'parked',
  lastPosition: {
    at: new Date().toISOString(),
    latitude: 23.75441,
    longitude: 90.43259,
    speedKmh: 0,
  },
  tracker: { id: uuid(300 + n), lastSignalAt: new Date().toISOString(), number: `900${n}`, numberEnd: `900${n}` },
  maintenance: null,
  usualDriver: null,
  trip: null,
  openTrips: 0,
  papers: KINDS.map((kind) => paper(kind)),
  lastMovedAt: null,
  distanceTodayKm: 12.4,
  ...values,
});

/** Today at an hour and minute of this computer's time, or some days from now. */
export const at = (hour: number, minute = 0, days = 0): string => {
  const date = new Date();
  date.setDate(date.getDate() + days);
  date.setHours(hour, minute, 0, 0);
  return date.toISOString();
};

export const driven = <T extends object>(n: number, values: T & Partial<DrivenTrip>) => ({
  id: uuid(500 + n),
  from: 'North Depot',
  to: 'Port Depot',
  startedAt: at(7),
  drivingNow: false,
  ...values,
});

export const listed = <T extends object>(n: number, values: T & Partial<ListedTrip>) => ({
  ...trip({ id: uuid(600 + n) }),
  startedAt: null,
  endedAt: null,
  distanceKm: null,
  ...values,
});

export const trip = (values: Partial<Trip> = {}): Trip => ({
  id: uuid(400),
  stage: 'scheduled',
  from: 'North Depot',
  to: 'Port Depot',
  departsAt: at(13),
  dueAt: at(14, 30),
  ...values,
});

type Row = { id: string; name: string };
export type Body = Record<string, unknown>;

/** Depots, drivers and vehicles in memory, behind the addresses of the API. */
export class FakeFleet {
  me: Me['user'] = {
    id: 'u',
    name: 'Ana Silva',
    email: 'ana@example.com',
    phoneNumber: null,
    photoUrl: null,
  };
  role: CompanyRole = 'admin';
  /** The only depots the person may change. */
  ownDepots: Depot[] | null = null;
  depots: DepotDetails[] = [];
  drivers: Driver[] = [];
  vehicles: VehicleDetails[] = [];
  trackers: Partial<Tracker>[] = [];
  /** In the Trips tab, of whichever vehicle or driver. */
  trips: (DriverTrip | VehicleTrip)[] = [];
  driverHistory: DriverVehicle[] = [];
  vehicleDrivers: DriverOfVehicle[] = [];
  maintenance: Maintenance[] = [];
  nextNames = { truck: 'TRK-1001', coveredVan: 'VAN-2001' };
  /** Answers these instead, by "METHOD /path" with the path after /api/v1. */
  answers: Record<string, () => Response> = {};
  /** Every request that changes something. A file is its name. */
  changes: { request: string; body: unknown }[] = [];
  /** What the pages asked for, with the query. */
  asked: string[] = [];
  private removed = new Map<string, Row>();

  readonly fetch = async (url: string | URL | Request, init: RequestInit = {}): Promise<Response> => {
    const { pathname, search, searchParams: query } = new URL(String(url), 'http://x');
    const path = pathname.replace('/api/v1', '');
    const method = init.method ?? 'GET';
    const body: Body =
      init.body instanceof FormData
        ? { file: (init.body.get('file') as File).name }
        : init.body
          ? (JSON.parse(init.body as string) as Body)
          : {};
    if (method === 'GET') this.asked.push(path + search);
    else this.changes.push({ request: `${method} ${path}`, body });
    const answer = this.answers[`${method} ${path}`];
    if (answer) return answer();
    if (path === '/auth/get-session') return Response.json(null);
    if (method === 'GET' && path === '/me') {
      return Response.json({
        user: this.me,
        company: { id: 'a', name: 'Acme' },
        role: this.role,
        depots: this.ownDepots,
      });
    }
    if (path === '/vehicles/next-name') {
      return Response.json({ name: this.nextNames[query.get('type') as 'truck' | 'coveredVan'] });
    }
    const more = this.more(method, path, query, body);
    if (more) return more;
    const [, list, id, action = '', kind] = path.split('/');
    if (list === 'trackers' && !id) {
      return Response.json({ ...page(this.trackers, query), counts: {} });
    }
    if (list !== 'depots' && list !== 'drivers' && list !== 'vehicles') return failed(404, 'HTTP_404');
    if (!id) return method === 'GET' ? this.list(list, query) : this.add(list, body);
    return this.one(list, method, id, action, kind as PaperKind, query, body);
  };

  /** Answers the addresses of one feature, in a class of its own. */
  protected more(
    _method: string,
    _path: string,
    _query: URLSearchParams,
    _body: Body,
  ): Response | undefined {
    return undefined;
  }

  /** The last request to `request`, such as "PATCH /drivers/…". */
  sent = (request: string) => this.changes.findLast((change) => change.request === request)?.body;
  lastAsked = (list: string) => this.asked.findLast((each) => each.startsWith(`${list}?`));

  set<K extends 'depots' | 'drivers' | 'vehicles'>(list: K, id: string, values: object) {
    this[list] = this[list].map((each) => (each.id === id ? { ...each, ...values } : each)) as this[K];
    return this[list].find((each) => each.id === id);
  }

  private list(list: 'depots' | 'drivers' | 'vehicles', query: URLSearchParams): Response {
    const q = (query.get('q') ?? '').toLowerCase();
    const show = query.get('show');
    const rows: (Row & { depot?: Row | null; type?: unknown })[] = this[list];
    const found = rows.filter(
      (row) =>
        JSON.stringify(Object.values(row)).toLowerCase().includes(q) &&
        (!query.has('depotId') || query.getAll('depotId').includes(row.depot?.id ?? '')) &&
        (!query.get('type') || row.type === query.get('type')),
    );
    if (list === 'depots') return Response.json(page(found, query));
    const inTab = (tab: string) =>
      found.filter((row) =>
        list === 'drivers' ? driverIn(row as Driver, tab) : vehicleIn(row as VehicleDetails, tab),
      );
    const tabs = [
      ...['onTheRoad', 'free', 'onLeave', 'absent', 'licenseExpiring'],
      ...['available', 'active', 'inMaintenance', 'offline', 'papersExpiring'],
    ];
    const counts = Object.fromEntries(tabs.map((tab) => [tab, inTab(tab).length]));
    const shown = show ? inTab(show) : found;
    return Response.json({ ...page(shown, query), counts: { all: found.length, ...counts } });
  }

  private add(list: 'depots' | 'drivers' | 'vehicles', body: Body): Response {
    const added =
      list === 'depots'
        ? depot(50, body)
        : list === 'drivers'
          ? { ...driver(50), ...this.driverValues(body) }
          : { ...vehicle(50, { tracker: null, status: 'notConnected' }), ...this.vehicleValues(body) };
    (this[list] as Row[]).unshift(added);
    this.nextNames = { truck: 'TRK-1002', coveredVan: 'VAN-2002' };
    return Response.json(added, { status: 201 });
  }

  private person = (id: unknown) => {
    const found = this.drivers.find((each) => each.id === id);
    return found && { id: found.id, name: found.name, photoUrl: found.photoUrl, phoneNumber: found.phoneNumber };
  };

  private driverValues({ depotId, usualVehicleId, away, ...body }: Body) {
    const usual = this.vehicles.find(({ id }) => id === usualVehicleId);
    return {
      ...body,
      ...(depotId !== undefined && { depot: this.depots.find(({ id }) => id === depotId) }),
      ...(usualVehicleId !== undefined && {
        usualVehicle: usual ? { id: usual.id, name: usual.name } : null,
      }),
      ...(away !== undefined && { duty: away ?? 'free' }),
    };
  }

  private vehicleValues({ depotId, usualDriverId, papers, ...body }: Body) {
    return {
      ...body,
      ...(depotId !== undefined && { depot: this.depots.find(({ id }) => id === depotId) }),
      ...(usualDriverId !== undefined && { usualDriver: this.person(usualDriverId) ?? null }),
      ...(papers !== undefined && {
        papers: KINDS.map((kind) => {
          const expiresOn = (papers as Partial<Record<PaperKind, string | null>>)[kind] ?? null;
          return paper(kind, { expiresOn, status: expiresOn ? 'valid' : 'missing' });
        }),
      }),
    };
  }

  private one(
    list: 'depots' | 'drivers' | 'vehicles',
    method: string,
    id: string,
    action: string,
    kind: PaperKind,
    query: URLSearchParams,
    body: Body,
  ): Response {
    if (action === 'restore') {
      (this[list] as Row[]).unshift(this.removed.get(id)!);
      return Response.json(this.removed.get(id));
    }
    const found = this[list].find((each) => each.id === id);
    if (!found) return failed(404, 'HTTP_404');
    switch (`${method} ${action}`) {
      case 'GET ':
        return Response.json(found);
      case 'PATCH ': {
        const values =
          list === 'drivers'
            ? this.driverValues(body)
            : list === 'vehicles'
              ? this.vehicleValues(body)
              : body;
        return Response.json(this.set(list, id, values));
      }
      case 'DELETE ':
        this.removed.set(id, found);
        (this[list] as Row[]) = this[list].filter((each) => each.id !== id);
        return new Response(null, { status: 204 });
      case 'GET trips':
        return Response.json(page(this.trips, query));
      case 'GET vehicles':
        return Response.json(page(this.driverHistory, query));
      case 'GET drivers':
        return Response.json(page(this.vehicleDrivers, query));
      case 'GET maintenance':
        return Response.json(page(this.maintenance, query));
      case 'PUT photo':
        return Response.json(this.set('drivers', id, { photoUrl: '/api/v1/photo?v=1' }));
      case 'DELETE photo':
        this.set('drivers', id, { photoUrl: null });
        return new Response(null, { status: 204 });
      case 'POST maintenance':
        return Response.json(
          this.set('vehicles', id, {
            status: 'inMaintenance',
            maintenance: { ...body, since: new Date().toISOString() },
          }),
        );
      case 'POST return-to-service':
        return Response.json(this.set('vehicles', id, { status: 'parked', maintenance: null }));
      case 'PUT papers': {
        const { papers } = found as VehicleDetails;
        const withFile = papers.map((each) => (each.kind === kind ? { ...each, hasFile: true } : each));
        return Response.json(this.set('vehicles', id, { papers: withFile }));
      }
      case 'DELETE papers':
        return new Response(null, { status: 204 });
    }
    return failed(404, 'HTTP_404');
  }
}

export function page<T>(all: T[], query: URLSearchParams) {
  const [number, limit] = [Number(query.get('page') ?? 1), Number(query.get('limit') ?? 20)];
  const data = all.slice((number - 1) * limit, number * limit);
  return { data, pagination: { page: number, limit, total: all.length } };
}

const driverIn = ({ duty, license }: Driver, tab: string) =>
  tab === 'licenseExpiring' ? license.status !== 'valid' : duty === tab;

function vehicleIn({ status, papers }: VehicleDetails, tab: string): boolean {
  if (tab === 'papersExpiring') return papers.some((each) => /expir/.test(each.status));
  return tab === 'available' ? status === 'idle' || status === 'parked' : status === tab;
}
