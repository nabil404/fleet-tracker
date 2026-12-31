import type { AppConfig } from '@/config/config';
import { noFix, payload } from '@test/utils/payload';
import { TraccarAdapter } from '../traccar.adapter';

const config = { traccarUrl: 'http://traccar.test', traccarToken: 'secret-token' } as AppConfig;
const to = new Date('2026-12-28T12:00:00Z');
const hoursBefore = (hours: number) => new Date(to.getTime() - hours * 3_600_000);

/** Stands in for Traccar: device 7 is phone-1, and every request is recorded. */
function fakeTraccar(positions: unknown[] = []) {
  const requests: { url: URL; init: RequestInit }[] = [];
  vi.stubGlobal('fetch', async (url: URL, init: RequestInit) => {
    init.signal?.throwIfAborted();
    requests.push({ url, init });
    const known = url.searchParams.get('uniqueId') === 'phone-1';
    return Response.json(
      url.pathname === '/api/devices' ? (known ? [{ id: 7, uniqueId: 'phone-1' }] : []) : positions,
    );
  });
  return requests;
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('TraccarAdapter', () => {
  it('accepts a forwarded position as tracker telemetry', () => {
    expect(new TraccarAdapter(config).parse(payload(), to)).toMatchObject({
      outcome: 'accepted',
      telemetry: { trackerUniqueId: 'phone-1', location: { speedKmh: 18.52 } },
    });
  });

  it('refuses a position from the future and names its tracker', () => {
    const future = payload({ fixTime: '2099-01-01T00:00:00.000+00:00' });
    expect(new TraccarAdapter(config).parse(future, to)).toEqual({
      outcome: 'refused',
      reason: 'future',
      trackerUniqueId: 'phone-1',
    });
  });

  it('names the invalid fields', () => {
    expect(new TraccarAdapter(config).parse(payload({ latitude: 91 }), to)).toEqual({
      outcome: 'invalid',
      fields: {
        'position.latitude': [
          { code: 'MAX_VALUE', message: expect.any(String), params: { max: 90 } },
        ],
      },
    });
  });

  it('converts stored positions to tracker telemetry', async () => {
    fakeTraccar([payload().position]);
    const found = await new TraccarAdapter(config).history('phone-1', hoursBefore(1), to);
    expect(found).toMatchObject([
      { trackerUniqueId: 'phone-1', location: { latitude: 23.8103, speedKmh: 18.52 } },
    ]);
  });

  it('asks for one hour at a time', async () => {
    const requests = fakeTraccar();
    await new TraccarAdapter(config).history('phone-1', hoursBefore(24), to);
    const ranges = requests.filter(({ url }) => url.pathname === '/api/positions');
    expect(ranges).toHaveLength(24);
    expect(ranges[0].url.searchParams.get('from')).toBe('2026-12-27T12:00:00.000Z');
    expect(ranges[0].url.searchParams.get('to')).toBe('2026-12-27T13:00:00.000Z');
    expect(ranges[23].url.searchParams.get('to')).toBe('2026-12-28T12:00:00.000Z');
    expect(ranges[0].url.searchParams.get('deviceId')).toBe('7');
  });

  it('sends the token as a bearer header', async () => {
    const requests = fakeTraccar();
    await new TraccarAdapter(config).history('phone-1', hoursBefore(1), to);
    for (const { init } of requests) {
      expect(new Headers(init.headers).get('Authorization')).toBe('Bearer secret-token');
    }
  });

  it('returns nothing for a device Traccar does not know', async () => {
    const requests = fakeTraccar();
    expect(await new TraccarAdapter(config).history('other', hoursBefore(1), to)).toEqual([]);
    expect(requests).toHaveLength(1);
  });

  it('skips malformed positions and keeps the rest', async () => {
    fakeTraccar([payload({ latitude: 999 }).position, payload().position]);
    const found = await new TraccarAdapter(config).history('phone-1', hoursBefore(1), to);
    expect(found).toHaveLength(1);
  });

  it('leaves out refused positions', async () => {
    fakeTraccar([payload({ fixTime: '2099-01-01T00:00:00.000+00:00' }).position]);
    expect(await new TraccarAdapter(config).history('phone-1', hoursBefore(1), to)).toEqual([]);
  });

  it('includes stored reports without a GPS fix', async () => {
    fakeTraccar([payload(noFix('2026-12-28T11:30:00.000+00:00')).position]);
    expect(await new TraccarAdapter(config).history('phone-1', hoursBefore(1), to)).toMatchObject([
      { recordedAt: new Date('2026-12-28T11:30:00Z'), location: null },
    ]);
  });

  it('leaves out a position from a fast clock, even once its time has passed', async () => {
    const wrongClock = payload({
      serverTime: '2026-12-28T10:00:00.000+00:00',
      fixTime: '2026-12-28T10:10:00.000+00:00',
    });
    fakeTraccar([wrongClock.position]);
    expect(await new TraccarAdapter(config).history('phone-1', hoursBefore(1), to)).toEqual([]);
  });

  it('adds a device', async () => {
    const requests = fakeTraccar();
    await new TraccarAdapter(config).register('1234567890123456');
    expect(requests).toHaveLength(1);
    const [{ url, init }] = requests;
    expect([init.method, url.href]).toEqual(['POST', 'http://traccar.test/api/devices']);
    expect(JSON.parse(init.body as string)).toEqual({
      uniqueId: '1234567890123456',
      name: 'Tracker 3456',
    });
    expect(Object.fromEntries(new Headers(init.headers))).toMatchObject({
      authorization: 'Bearer secret-token',
      'content-type': 'application/json',
    });
  });

  it('fails when Traccar does not add the device', async () => {
    vi.stubGlobal('fetch', async () => new Response('no', { status: 400 }));
    await expect(new TraccarAdapter(config).register('1234567890123456')).rejects.toThrow(/400/);
  });

  it('reports an error status', async () => {
    vi.stubGlobal('fetch', async () => new Response('no', { status: 401 }));
    await expect(new TraccarAdapter(config).history('phone-1', hoursBefore(1), to)).rejects.toThrow(
      /401/,
    );
  });

  it('gives up after 10 seconds', async () => {
    fakeTraccar();
    const timeout = vi.spyOn(AbortSignal, 'timeout').mockReturnValue(AbortSignal.abort());
    await expect(
      new TraccarAdapter(config).history('phone-1', hoursBefore(1), to),
    ).rejects.toThrow();
    expect(timeout).toHaveBeenCalledWith(10_000);
  });
});
