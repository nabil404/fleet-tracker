import { noFix, payload } from '@test/utils/payload.js';
import { toTrackerTelemetry, traccarPayloadSchema } from '../traccar-payload.js';

const now = new Date('2026-12-28T10:00:05Z');

function convert(input: ReturnType<typeof payload>) {
  const result = toTrackerTelemetry(traccarPayloadSchema.parse(input), now);
  if (!result.ok) throw new Error(result.reason);
  return result.telemetry;
}

describe('Traccar positions', () => {
  it('keeps the tracker, time and place', () => {
    expect(convert(payload())).toMatchObject({
      source: 'traccar',
      trackerUniqueId: 'phone-1',
      recordedAt: new Date('2026-12-28T10:00:00Z'),
      location: {
        latitude: 23.8103,
        longitude: 90.4125,
        course: 90,
        altitudeM: 8,
        accuracyM: 5,
      },
    });
  });

  it('converts knots to km/h', () => {
    expect(convert(payload()).location?.speedKmh).toBeCloseTo(18.52);
  });

  it('keeps a missing ignition as null', () => {
    expect(convert(payload()).ignition).toBeNull();
  });

  it('keeps ignition false as false', () => {
    expect(convert(payload({ attributes: { ignition: false } })).ignition).toBe(false);
  });

  it('reads accuracy 0 as not sent, because Traccar fills it in', () => {
    expect(convert(payload({ accuracy: 0 })).location?.accuracyM).toBeNull();
  });

  it.each([
    [70, 70],
    [0, 0],
    [undefined, null],
    [-1, null],
    [101, null],
  ])('reads battery level %s as %s', (batteryLevel, expected) => {
    expect(convert(payload({ attributes: { batteryLevel } })).batteryPercent).toBe(expected);
  });

  it('ignores extra fields from Traccar', () => {
    expect(traccarPayloadSchema.safeParse(payload({ somethingNew: 1 })).success).toBe(true);
  });

  it.each([
    { latitude: 91 },
    { longitude: -181 },
    { fixTime: 'yesterday' },
    { deviceTime: undefined },
    { latitude: null },
  ])('refuses %o', (bad) => {
    expect(traccarPayloadSchema.safeParse(payload(bad)).success).toBe(false);
  });

  it('keeps a report without a GPS fix, but not the old place or time Traccar repeats', () => {
    const report = noFix('2026-12-28T10:00:03.000+00:00', { ignition: true, batteryLevel: 70 });
    expect(convert(payload({ ...report, fixTime: '2026-12-28T09:00:00.000+00:00' }))).toEqual({
      source: 'traccar',
      trackerUniqueId: 'phone-1',
      recordedAt: new Date('2026-12-28T10:00:03Z'),
      location: null,
      ignition: true,
      batteryPercent: 70,
    });
  });

  it('refuses a report without a GPS fix when the device clock is more than 5 minutes ahead', () => {
    expect(toTrackerTelemetry(payload(noFix('2026-12-28T10:05:06.000+00:00')), now)).toEqual({
      ok: false,
      reason: 'future',
    });
  });

  it('refuses a position more than 5 minutes ahead', () => {
    const late = payload({ fixTime: '2026-12-28T10:05:06.000+00:00' });
    expect(toTrackerTelemetry(late, now)).toEqual({ ok: false, reason: 'future' });
  });

  it('accepts a position 5 minutes ahead', () => {
    const edge = payload({ fixTime: '2026-12-28T10:05:05.000+00:00' });
    expect(toTrackerTelemetry(edge, now).ok).toBe(true);
  });

  it('still refuses a position from the future after its time has passed', () => {
    const wrongClock = traccarPayloadSchema.parse(
      payload({
        serverTime: '2026-12-28T10:00:00.000+00:00',
        fixTime: '2026-12-28T10:10:00.000+00:00',
      }),
    );
    const later = new Date('2026-12-28T10:11:00Z');
    expect(toTrackerTelemetry(wrongClock, later)).toEqual({ ok: false, reason: 'future' });
  });

  it('accepts a position that reached Traccar long after its GPS time', () => {
    const buffered = traccarPayloadSchema.parse(
      payload({ serverTime: '2026-12-28T12:00:00.000+00:00' }),
    );
    expect(toTrackerTelemetry(buffered, new Date('2026-12-28T12:00:01Z')).ok).toBe(true);
  });
});
