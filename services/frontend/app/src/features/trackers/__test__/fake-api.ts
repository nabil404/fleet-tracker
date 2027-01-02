import type { CompanyRole } from '@tracker/types/company';
import type { Depot } from '@tracker/types/depots';
import type { Tracker, TrackerEvent, Vehicle } from '@tracker/types/trackers';

const failed = (status: number, code: string, params = {}) =>
  Response.json({ error: { code, message: '', params } }, { status });

const page = <T>(all: T[], query: URLSearchParams) => {
  const [number, limit] = [Number(query.get('page') ?? 1), Number(query.get('limit') ?? 20)];
  const data = all.slice((number - 1) * limit, number * limit);
  return { data, pagination: { page: number, limit, total: all.length } };
};

export const uuid = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;

/** Tracker 1 has the number 4000000000000001, and so on. */
export const tracker = (n: number, values: Partial<Tracker> = {}): Tracker => ({
  id: uuid(n),
  number: String(4_000_000_000_000_000 + n),
  numberEnd: String(n).padStart(4, '0'),
  phoneNumber: `555-${String(n).padStart(4, '0')}`,
  status: 'connected',
  vehicle: null,
  depotId: null,
  lastSignal: { at: new Date().toISOString(), location: null, batteryPercent: null },
  ...values,
});

export const van: Vehicle = { id: uuid(901), name: 'Van 1' };
export const truck: Vehicle = { id: uuid(902), name: 'Truck 2' };

/** The parts of the API that the Trackers page uses, with the trackers in memory. */
export class FakeApi {
  role: CompanyRole = 'admin';
  /** The only depots the person may change. */
  ownDepots: Depot[] | null = null;
  trackers: Tracker[] = [];
  vehicles: Vehicle[] = [van, truck];
  history: TrackerEvent[] = [];
  /** Answers these instead, by "METHOD /path" with the path after /api/v1. */
  answers: Record<string, () => Response> = {};
  /** Every request that changes trackers, such as "POST /trackers". */
  changes: { request: string; body: unknown }[] = [];
  /** The addresses of the lists that the page asked for. */
  lists: string[] = [];
  private removed = new Map<string, Tracker>();

  /** Stands in for fetch. */
  readonly fetch = async (url: string, init: RequestInit = {}): Promise<Response> => {
    const { pathname, search, searchParams: query } = new URL(url, 'http://x');
    const path = pathname.replace('/api/v1', '');
    const method = init.method ?? 'GET';
    const body = init.body ? (JSON.parse(init.body as string) as Record<string, unknown>) : {};
    if (method !== 'GET' && path.startsWith('/trackers')) this.changes.push({ request: `${method} ${path}`, body });
    const answer = this.answers[`${method} ${path}`];
    if (answer) return answer();

    if (path === '/auth/get-session') return Response.json(null);
    if (path === '/auth/sign-out') return Response.json({ success: true });
    if (path === '/me') {
      return Response.json({
        user: {
          id: 'u',
          name: 'Ana Silva',
          email: 'ana@example.com',
          phoneNumber: null,
          photoUrl: null,
        },
        company: { id: 'a', name: 'Acme' },
        role: this.role,
        depots: this.ownDepots,
      });
    }
    if (path === '/vehicles') {
      const free = this.vehicles.filter((v) => !this.trackers.some((t) => t.vehicle?.id === v.id));
      const q = (query.get('q') ?? '').toLowerCase();
      return Response.json(page(free.filter((v) => v.name.toLowerCase().includes(q)), query));
    }
    const vehicle = this.vehicles.find(({ id }) => path === `/vehicles/${id}`);
    if (vehicle) {
      const on = this.trackers.find((each) => each.vehicle?.id === vehicle.id);
      return Response.json({ ...vehicle, tracker: on ? { id: on.id } : null });
    }
    if (path === '/trackers' && method === 'GET') {
      this.lists.push(search);
      return Response.json(this.list(query));
    }
    if (path === '/trackers') {
      const added = tracker(this.trackers.length + 1, {
        phoneNumber: body.phoneNumber as string,
        status: 'waiting',
        lastSignal: null,
      });
      this.trackers.unshift(added);
      return Response.json(added, { status: 201 });
    }
    return this.one(method, path, query, body);
  };

  find = (id: string) => this.trackers.find((each) => each.id === id);

  set(id: string, values: Partial<Tracker>): Tracker {
    this.trackers = this.trackers.map((each) => (each.id === id ? { ...each, ...values } : each));
    return this.find(id)!;
  }

  private list(query: URLSearchParams) {
    const q = (query.get('q') ?? '').toLowerCase();
    const found = this.trackers.filter(({ number, phoneNumber, vehicle }) =>
      `${number} ${phoneNumber} ${vehicle?.name}`.toLowerCase().includes(q),
    );
    const count = (status: string) => found.filter((each) => each.status === status).length;
    const status = query.get('status');
    const shown = found.filter(
      (each) =>
        (!status || each.status === status) && (query.get('linked') !== 'false' || !each.vehicle),
    );
    return {
      ...page(shown, query),
      counts: {
        all: found.length,
        connected: count('connected'),
        waiting: count('waiting'),
        offline: count('offline'),
        faulty: count('faulty'),
        notLinked: found.filter((each) => !each.vehicle).length,
      },
    };
  }

  private one(
    method: string,
    path: string,
    query: URLSearchParams,
    body: Record<string, unknown>,
  ): Response {
    const [, , id, action = ''] = path.split('/');
    if (action === 'restore') {
      this.trackers.unshift(this.removed.get(id)!);
      return Response.json(this.find(id));
    }
    const found = this.find(id);
    if (!found) return failed(404, 'HTTP_404');
    switch (`${method} ${action}`) {
      case 'GET ':
        return Response.json(found);
      case 'GET setup':
        return Response.json({
          link: `https://gps.example/?id=${found.number}`,
          serverUrl: 'https://gps.example/',
          number: found.number,
          accuracy: 'highest',
          intervalSeconds: 30,
          heartbeatSeconds: 300,
        });
      case 'GET history':
        return Response.json(page(this.history, query));
      case 'PATCH ': {
        const { faulty, ...values } = body;
        const status = faulty === undefined ? found.status : faulty ? 'faulty' : 'connected';
        return Response.json(this.set(id, { ...values, status }));
      }
      case 'PUT vehicle': {
        const vehicle = this.vehicles.find((each) => each.id === body.vehicleId) ?? null;
        return Response.json(this.set(id, { vehicle }));
      }
      case 'POST replace': {
        const { vehicle } = found;
        this.set(id, { vehicle: null, status: 'faulty' });
        return Response.json(this.set(body.trackerId as string, { vehicle }));
      }
      case 'POST renew-number':
        return Response.json(
          this.set(id, { number: '7777777777777777', numberEnd: '7777', status: 'waiting', lastSignal: null }),
        );
      case 'DELETE ':
        this.removed.set(id, found);
        this.trackers = this.trackers.filter((each) => each.id !== id);
        return new Response(null, { status: 204 });
    }
    return failed(404, 'HTTP_404');
  }
}

export { failed };
