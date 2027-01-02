import type { INestApplication } from '@nestjs/common';
import type { VehicleDetails, VehicleList, VehicleStatus } from '@tracker/types/vehicles';
import { sql } from 'drizzle-orm';
import { TelemetryStore } from '@/modules/telemetry/telemetry-store';
import { testConfig } from '@test/utils/config';
import {
  COMPANY,
  COMPANY_B,
  executeAs,
  resetDb,
  seedTracker,
  seedTrip,
  seedVehicle,
  testDb,
} from '@test/utils/database';
import { depotBody, Fleet, inDays, jpeg, UNKNOWN_ID } from '@test/utils/fleet';
import { trackerTelemetry } from '@test/utils/payload';
import { Browser, signedIn as signIn, type Person } from '@test/utils/people';
import { startApi } from '@test/utils/start-api';

const db = testDb();
const store = new TelemetryStore(db);
let app: INestApplication;
let owner: Browser;
let fleet: Fleet;

beforeAll(async () => {
  app = await startApi(testConfig);
});
beforeEach(async () => {
  await resetDb(db);
  owner = await signedIn('owner@example.com');
  fleet = await Fleet.of(owner);
});
afterAll(async () => {
  await app.close();
  await db.$client.end();
});

const signedIn = (email: string, person?: Person) => signIn(db, app, email, person);
const list = async (query = '') => (await owner.get(`/vehicles${query}`)).body as VehicleList;
const names = async (query = '') => (await list(query)).data.map(({ name }) => name);
const read = async (id: string) => (await owner.get(`/vehicles/${id}`)).body as VehicleDetails;
const patch = (id: string, body: object) => owner.patch(`/vehicles/${id}`, body);
const toMaintenance = (id: string) =>
  owner.post(`/vehicles/${id}/maintenance`, { reason: 'Brakes', expectedBackOn: inDays(2) });
const conflict = (code: string, params: object = {}) => ({
  status: 409,
  body: { error: { code, params } },
});

/** A report from some minutes ago. Without `at` it has no GPS fix. */
const report = (
  number: string,
  minutesAgo: number,
  { speedKmh = 0, ignition = null as boolean | null, at = [23.81, 90.41] as number[] | null } = {},
) => {
  const recordedAt = new Date(Date.now() - minutesAgo * 60_000);
  const base = trackerTelemetry({ fixTime: recordedAt.toISOString() }, number);
  const location = at && { ...base.location!, latitude: at[0], longitude: at[1], speedKmh };
  return store.save({ ...base, recordedAt, ignition, location });
};
/** A vehicle whose tracker was put on it long ago. */
const tracked = async (name: string, number = name) => {
  const { vehicleId, trackerId } = await seedVehicle(db, { uniqueId: number });
  await executeAs(db, COMPANY, sql`update vehicles set name = ${name} where id = ${vehicleId}`);
  return { vehicleId, trackerId };
};

describe('records', () => {
  it('adds a vehicle with its papers, usual driver and tracker in one request', async () => {
    const usual = await fleet.addDriver({ name: 'Karim', phoneNumber: '555-0112' });
    const trackerId = await seedTracker(db, { uniqueId: 'phone-1' });
    const registration = inDays(400);
    const insurance = inDays(6);
    const vehicle = await fleet.addVehicle({
      name: 'TRK-1042',
      plate: 'TA 11-2045',
      odometerKm: 41_000,
      nextServiceKm: 43_000,
      papers: { registration, insurance },
      usualDriverId: usual.id,
      trackerId,
    });
    expect(vehicle).toEqual({
      id: expect.any(String),
      name: 'TRK-1042',
      plate: 'TA 11-2045',
      type: 'truck',
      model: 'Isuzu FVR',
      capacityTonnes: 10,
      depot: { id: fleet.depotId, name: 'North' },
      odometerKm: 41_000,
      nextServiceKm: 43_000,
      status: 'notConnected',
      lastPosition: null,
      tracker: { id: trackerId, number: 'phone-1', numberEnd: 'ne-1', lastSignalAt: null },
      maintenance: null,
      usualDriver: { id: usual.id, name: 'Karim', photoUrl: null, phoneNumber: '555-0112' },
      trip: null,
      openTrips: 0,
      papers: [
        { kind: 'registration', expiresOn: registration, status: 'valid', hasFile: false },
        { kind: 'fitness', expiresOn: null, status: 'missing', hasFile: false },
        { kind: 'insurance', expiresOn: insurance, status: 'expiring', hasFile: false },
        { kind: 'routePermit', expiresOn: null, status: 'missing', hasFile: false },
      ],
      lastMovedAt: null,
      distanceTodayKm: 0,
    });
    const { lastMovedAt: _, distanceTodayKm: __, ...row } = vehicle;
    expect((await list()).data).toEqual([row]);
  });

  it('saves nothing when one part is refused', async () => {
    const { id: usualDriverId } = await fleet.addDriver();
    const body = fleet.vehicleBody({ usualDriverId, trackerId: UNKNOWN_ID });
    expect((await owner.post('/vehicles', body)).status).toBe(404);
    expect((await list()).counts.all).toBe(0);
    expect((await owner.get(`/drivers/${usualDriverId}`)).body.usualVehicle).toBeNull();
  });

  it('refuses an ID or a plate in use, however it is written', async () => {
    await fleet.addVehicle({ name: 'TRK-1', plate: 'TA 11-2045' });
    const again = (changes: object) => owner.post('/vehicles', fleet.vehicleBody(changes));
    expect(await again({ name: 'trk-1' })).toMatchObject(conflict('VEHICLE_NAME_TAKEN'));
    expect(await again({ plate: 'ta112045' })).toMatchObject(
      conflict('VEHICLE_PLATE_TAKEN', { vehicleName: 'TRK-1' }),
    );
  });

  it('tells plates in Bangla apart', async () => {
    await fleet.addVehicle({ plate: 'ঢাকা মেট্রো-ট ১১-২০৪৫' });
    await fleet.addVehicle({ plate: 'ঢাকা মেট্রো-ট ১১-২০৪৬' });
    const same = fleet.vehicleBody({ plate: 'ঢাকা মেট্রো ট ১১ ২০৪৫' });
    expect((await owner.post('/vehicles', same)).status).toBe(409);
  });

  it('refuses a next service before the odometer, also when only one of them changes', async () => {
    const { id } = await fleet.addVehicle({ odometerKm: 1000, nextServiceKm: 2000 });
    const { status, body } = await patch(id, { nextServiceKm: 900 });
    expect([status, body.error.fields.nextServiceKm[0]]).toMatchObject([
      400,
      { code: 'MIN_VALUE', params: { min: 1000 } },
    ]);
    expect((await patch(id, { odometerKm: 2001 })).status).toBe(400);
    expect((await patch(id, { nextServiceKm: null, odometerKm: 2001 })).status).toBe(200);
  });

  it('changes only what is sent, and never the ID', async () => {
    const before = await fleet.addVehicle({ papers: { fitness: inDays(50) } });
    const { body } = await patch(before.id, { model: 'Hino 500', name: 'Other' });
    expect(body).toEqual({ ...before, model: 'Hino 500' });
    const cleared = await patch(before.id, { papers: { fitness: null } });
    expect(cleared.body.papers[1]).toMatchObject({ kind: 'fitness', status: 'missing' });
  });

  it('suggests the next ID, and never one that was used', async () => {
    const next = async (type: string) =>
      (await owner.get(`/vehicles/next-name?type=${type}`)).body.name as string;
    expect([await next('truck'), await next('coveredVan')]).toEqual(['TRK-1001', 'VAN-2001']);
    const { id } = await fleet.addVehicle({ name: 'TRK-1060' });
    await fleet.addVehicle({ name: 'TRK-old-5000' });
    await owner.delete(`/vehicles/${id}`);
    expect(await next('truck')).toBe('TRK-1061');
  });

  it('shows a vehicle from before the details existed', async () => {
    const { vehicleId } = await tracked('Demo vehicle 1');
    expect(await read(vehicleId)).toMatchObject({
      name: 'Demo vehicle 1',
      plate: null,
      type: null,
      depot: null,
      capacityTonnes: null,
    });
    expect((await patch(vehicleId, { plate: 'TA 1' })).status).toBe(200);
  });
});

describe('trips', () => {
  it('shows the one on the road, then the one that leaves next, with its driver', async () => {
    const { id: driverId } = await fleet.addDriver({ name: 'Karim', phoneNumber: '555-0112' });
    const { id: vehicleId } = await fleet.addVehicle();
    const later = (hours: number) => new Date(Date.now() + hours * 3_600_000);
    await seedTrip(db, { vehicleId, driverId, stage: 'ended', departsAt: later(-9) });
    await seedTrip(db, { vehicleId, driverId, departsAt: later(48) });
    const next = await seedTrip(db, { vehicleId, departsAt: later(24) });
    expect(await read(vehicleId)).toMatchObject({
      openTrips: 2,
      trip: { id: next, stage: 'scheduled', driver: null },
    });
    const now = await seedTrip(db, { vehicleId, driverId, stage: 'onTheRoad' });
    const driver = { id: driverId, name: 'Karim', photoUrl: null, phoneNumber: '555-0112' };
    const { openTrips, trip } = (await list()).data[0];
    expect([openTrips, trip]).toMatchObject([
      3,
      { id: now, stage: 'onTheRoad', from: 'North Depot', to: 'Port Depot', driver },
    ]);
  });

  it('lists the planned trips, the next first, then those that left, with their distance', async () => {
    const { vehicleId } = await tracked('Vehicle', 'phone-1');
    const { id: driverId } = await fleet.addDriver({ name: 'Karim' });
    const ago = (minutes: number) => new Date(Date.now() - minutes * 60_000);
    // About 1.11 km apart. The first is from before the trip left.
    await report('phone-1', 40, { speedKmh: 40, at: [23.79, 90.4] });
    await report('phone-1', 20, { speedKmh: 40, at: [23.8, 90.4] });
    await report('phone-1', 10, { speedKmh: 40, at: [23.81, 90.4] });
    await seedTrip(db, { vehicleId, departsAt: ago(-2880), places: ['A', 'later'] });
    await seedTrip(db, { vehicleId, driverId, departsAt: ago(-60), places: ['A', 'next'] });
    await seedTrip(db, { vehicleId, stage: 'ended', departsAt: ago(900), places: ['A', 'old'] });
    await seedTrip(db, { vehicleId, stage: 'ended', departsAt: ago(300), places: ['A', 'new'] });
    await seedTrip(db, { vehicleId, stage: 'onTheRoad', departsAt: ago(30), places: ['A', 'now'] });
    expect((await owner.get(`/vehicles/${vehicleId}/trips`)).body).toMatchObject({
      pagination: { total: 5 },
      data: [
        {
          to: 'next',
          stage: 'scheduled',
          driver: { name: 'Karim' },
          startedAt: null,
          distanceKm: null,
        },
        { to: 'later', stage: 'scheduled', driver: null },
        { to: 'now', stage: 'onTheRoad', endedAt: null, distanceKm: 1.1 },
        { to: 'new', stage: 'ended', endedAt: expect.any(String), distanceKm: null },
        { to: 'old', stage: 'ended' },
      ],
    });
  });

  it('lists who drove each trip, also one who left, but no plans', async () => {
    const usual = await fleet.addDriver({ name: 'Usual' });
    const now = await fleet.addDriver({ name: 'Now' });
    const left = await fleet.addDriver({ name: 'Left' });
    const { id: vehicleId } = await fleet.addVehicle({ usualDriverId: usual.id });
    const ago = (hours: number) => new Date(Date.now() - hours * 3_600_000);
    const drove = (driverId: string | null, hours: number, places?: string[]) =>
      seedTrip(db, { vehicleId, driverId, stage: 'ended', departsAt: ago(hours), places });
    await drove(left.id, 30);
    await drove(now.id, 9, ['Port Depot', 'Mill Gate', 'City Center']);
    await drove(null, 20);
    await seedTrip(db, { vehicleId, driverId: usual.id, departsAt: ago(-5) });
    // It left before the last one that ended.
    await seedTrip(db, { vehicleId, driverId: now.id, stage: 'onTheRoad', departsAt: ago(10) });
    await owner.delete(`/drivers/${left.id}`);
    expect((await owner.get(`/vehicles/${vehicleId}/drivers`)).body).toMatchObject({
      pagination: { total: 3 },
      data: [
        { driver: { name: 'Now' }, drivingNow: true },
        { driver: { name: 'Now' }, drivingNow: false, from: 'Port Depot', to: 'City Center' },
        { driver: { name: 'Left' }, drivingNow: false, from: 'North Depot', to: 'Port Depot' },
      ],
    });
    const { body } = await owner.get(`/vehicles/${vehicleId}/drivers?limit=1&page=3`);
    expect(body).toMatchObject({ pagination: { total: 3 }, data: [{ driver: { name: 'Left' } }] });
  });
});

describe('usual driver and tracker', () => {
  it('changes and clears the usual driver, who can have several vehicles', async () => {
    const { id: usualDriverId } = await fleet.addDriver();
    const first = await fleet.addVehicle({ usualDriverId });
    const { id } = await fleet.addVehicle({ usualDriverId });
    expect((await read(first.id)).usualDriver?.id).toBe(usualDriverId);
    expect((await patch(id, { usualDriverId: UNKNOWN_ID })).status).toBe(404);
    expect((await patch(id, { usualDriverId: null })).body.usualDriver).toBeNull();
    expect((await read(first.id)).usualDriver?.id).toBe(usualDriverId);
  });

  it('changes and removes the tracker, and refuses one that is not free', async () => {
    const free = await seedTracker(db, { uniqueId: 'phone-1' });
    const spare = await seedTracker(db, { uniqueId: 'phone-2' });
    const { trackerId: used } = await tracked('Other', 'phone-3');
    const { id } = await fleet.addVehicle({ trackerId: free });
    expect((await patch(id, { trackerId: used })).status).toBe(409);
    expect((await patch(id, { trackerId: spare })).body.tracker.id).toBe(spare);
    await owner.patch(`/trackers/${free}`, { faulty: true });
    expect((await patch(id, { trackerId: free })).status).toBe(409);
    expect((await patch(id, { trackerId: null })).body.tracker).toBeNull();
  });
});

describe('maintenance', () => {
  it('keeps the tracker, the usual driver and the trips', async () => {
    const { id: usualDriverId } = await fleet.addDriver();
    const trackerId = await seedTracker(db, { uniqueId: 'phone-1' });
    const { id } = await fleet.addVehicle({ usualDriverId, trackerId });
    await seedTrip(db, { vehicleId: id });
    const { status, body } = await toMaintenance(id);
    expect([status, body]).toMatchObject([
      200,
      {
        status: 'inMaintenance',
        maintenance: { reason: 'Brakes', expectedBackOn: inDays(2) },
        usualDriver: { id: usualDriverId },
        tracker: { id: trackerId },
        openTrips: 1,
      },
    ]);
    expect(await toMaintenance(id)).toMatchObject(conflict('VEHICLE_IN_MAINTENANCE'));

    const back = await owner.post(`/vehicles/${id}/return-to-service`);
    expect(back.body).toMatchObject({ status: 'notConnected', maintenance: null });
    expect((await owner.post(`/vehicles/${id}/return-to-service`)).status).toBe(200);
    const history = await owner.get(`/vehicles/${id}/maintenance`);
    expect(history.body).toMatchObject({
      data: [{ reason: 'Brakes', until: expect.any(String) }],
      pagination: { total: 1 },
    });
  });
});

describe('status', () => {
  type Case = [VehicleStatus, string, (number: string) => Promise<unknown>];
  const cases: Case[] = [
    ['notConnected', 'its tracker has sent nothing', async () => {}],
    ['offline', 'the last report is old', (n) => report(n, 20, { speedKmh: 50 })],
    ['active', 'it moves', (n) => report(n, 1, { speedKmh: 0.5 })],
    ['parked', 'the speed rounds to 0', (n) => report(n, 1, { speedKmh: 0.4 })],
    ['idle', 'the engine is on', (n) => report(n, 1, { ignition: true })],
    [
      'idle',
      'it moved a while ago, and the engine is not known',
      async (n) => {
        await report(n, 29, { speedKmh: 30 });
        await report(n, 1);
      },
    ],
    [
      'parked',
      'it moved longer ago',
      async (n) => {
        await report(n, 31, { speedKmh: 30 });
        await report(n, 1);
      },
    ],
    [
      'parked',
      'the engine is off, though it just moved',
      async (n) => {
        await report(n, 5, { speedKmh: 30 });
        await report(n, 1, { ignition: false });
      },
    ],
    [
      'idle',
      'it was moving when it lost its GPS fix',
      async (n) => {
        await report(n, 20, { speedKmh: 30 });
        await report(n, 1, { at: null });
      },
    ],
  ];
  it.each(cases)('is %s when %s', async (status, _, send) => {
    const { vehicleId } = await tracked('Vehicle', 'phone-1');
    await send('phone-1');
    expect((await read(vehicleId)).status).toBe(status);
  });

  it('is offline with a faulty tracker, and notConnected without one', async () => {
    const { vehicleId, trackerId } = await tracked('Vehicle', 'phone-1');
    await report('phone-1', 1, { speedKmh: 30 });
    await owner.patch(`/trackers/${trackerId}`, { faulty: true });
    expect((await read(vehicleId)).status).toBe('offline');
    await patch(vehicleId, { trackerId: null });
    expect((await read(vehicleId)).status).toBe('notConnected');
  });
});

describe('details', () => {
  it('adds up the distance of today while moving, and says when it last moved', async () => {
    const { vehicleId } = await tracked('Vehicle', 'phone-1');
    // About 1.11 km apart. Minutes, so that the test also works just after midnight.
    await report('phone-1', 0.4, { speedKmh: 40, at: [23.8, 90.4] });
    await report('phone-1', 0.3, { speedKmh: 40, at: [23.81, 90.4] });
    await report('phone-1', 0.2, { at: [23.82, 90.4] });
    // Drift while it stands.
    await report('phone-1', 0.1, { at: [23.83, 90.4] });
    // Yesterday, or before.
    await report('phone-1', 24 * 60, { speedKmh: 40, at: [22, 91] });
    const vehicle = await read(vehicleId);
    expect(vehicle.distanceTodayKm).toBe(2.2);
    const movedAgo = Date.now() - Date.parse(vehicle.lastMovedAt!);
    expect(movedAgo).toBeGreaterThan(17_000);
    expect(movedAgo).toBeLessThan(40_000);
    expect(vehicle.lastPosition).toMatchObject({ latitude: 23.83, longitude: 90.4, speedKmh: 0 });
  });
});

describe('the list', () => {
  it('filters by tab, and counts every tab whichever is open', async () => {
    await tracked('A active', 'a');
    await report('a', 1, { speedKmh: 30 });
    await tracked('B idle', 'b');
    await report('b', 1, { ignition: true });
    const parked = await tracked('C parked', 'c');
    await report('c', 1, { ignition: false });
    await patch(parked.vehicleId, { papers: { fitness: inDays(-1), insurance: inDays(3) } });
    await tracked('D offline', 'd');
    await report('d', 60);
    const { id } = await fleet.addVehicle({ name: 'E workshop', papers: { fitness: inDays(30) } });
    await toMaintenance(id);
    await fleet.addVehicle({ name: 'F new', papers: { fitness: inDays(31) } });

    const counts = {
      all: 6,
      available: 2,
      active: 1,
      inMaintenance: 1,
      offline: 1,
      papersExpiring: 2,
    };
    const tabs = {
      available: ['B idle', 'C parked'],
      active: ['A active'],
      inMaintenance: ['E workshop'],
      offline: ['D offline'],
      papersExpiring: ['C parked', 'E workshop'],
    };
    for (const [show, expected] of Object.entries(tabs)) {
      const page = await list(`?show=${show}`);
      expect(page.data.map(({ name }) => name)).toEqual(expected);
      expect(page.pagination.total).toBe(expected.length);
      expect(page.counts).toEqual(counts);
    }
    expect((await list('?page=2&limit=4')).data.map(({ name }) => name)).toEqual([
      'E workshop',
      'F new',
    ]);
    expect((await list('?q=workshop')).counts).toMatchObject({ all: 1, inMaintenance: 1 });
  });

  it('searches ID, plate and drivers of open trips, and filters by type, depot and tracker', async () => {
    const { id: karim } = await fleet.addDriver({ name: 'Karim' });
    const { id: biplob } = await fleet.addDriver({ name: 'Biplob' });
    const { body: port } = await owner.post('/depots', depotBody({ name: 'Port' }));
    const truck = await fleet.addVehicle({ name: 'TRK-1', plate: 'TA 11' });
    await seedTrip(db, { vehicleId: truck.id, driverId: karim });
    await seedTrip(db, { vehicleId: truck.id, driverId: biplob, stage: 'ended' });
    await fleet.addVehicle({ name: 'VAN-2', plate: 'NA 17', type: 'coveredVan', depotId: port.id });
    await tracked('Tracked');
    expect(await names('?q=trk-')).toEqual(['TRK-1']);
    expect(await names('?q=na%2017')).toEqual(['VAN-2']);
    // People type a plate with and without spaces and hyphens.
    expect(await names('?q=NA-17')).toEqual(['VAN-2']);
    expect(await names('?q=na17')).toEqual(['VAN-2']);
    expect(await names('?q=-')).toEqual(['TRK-1', 'VAN-2']);
    expect(await names('?q=karim')).toEqual(['TRK-1']);
    expect(await names('?q=biplob')).toEqual([]);
    expect(await names('?type=coveredVan')).toEqual(['VAN-2']);
    expect(await names(`?depotId=${port.id}`)).toEqual(['VAN-2']);
    expect(await names('?hasTracker=true')).toEqual(['Tracked']);
    expect(await names('?hasTracker=false')).toEqual(['TRK-1', 'VAN-2']);
    expect((await owner.get('/vehicles?type=bus')).status).toBe(400);
  });
});

describe('removing', () => {
  it('frees the tracker, leaves the map, and Undo brings everything back', async () => {
    const { id: usualDriverId } = await fleet.addDriver();
    const { vehicleId, trackerId } = await tracked('TRK-1', 'phone-1');
    await patch(vehicleId, { usualDriverId });
    await seedTrip(db, { vehicleId, driverId: usualDriverId });
    await report('phone-1', 1, { speedKmh: 30 });
    const before = await read(vehicleId);
    expect(await store.latestForCompany(COMPANY)).toHaveLength(1);

    expect((await owner.delete(`/vehicles/${vehicleId}`)).status).toBe(204);
    expect((await owner.get(`/vehicles/${vehicleId}`)).status).toBe(404);
    expect(await names()).toEqual([]);
    expect((await owner.get(`/drivers/${usualDriverId}`)).body).toMatchObject({
      usualVehicle: null,
      openTrips: 1,
    });
    expect((await owner.get(`/trackers/${trackerId}`)).body.vehicle).toBeNull();
    expect(await store.latestForCompany(COMPANY)).toEqual([]);
    // It is saved for the history, and not sent to the map.
    expect(await report('phone-1', 0.5)).toEqual({ outcome: 'saved', latest: null });
    expect((await owner.put(`/trackers/${trackerId}/vehicle`, { vehicleId })).status).toBe(404);

    const { status, body } = await owner.post(`/vehicles/${vehicleId}/restore`);
    expect([status, body]).toMatchObject([
      200,
      { usualDriver: before.usualDriver, openTrips: 1, tracker: { id: trackerId } },
    ]);
    expect(await store.latestForCompany(COMPANY)).toHaveLength(1);
  });

  it('comes back without a tracker that is somewhere else by now', async () => {
    const trackerId = await seedTracker(db, { uniqueId: 'phone-1' });
    const { id } = await fleet.addVehicle({ trackerId });
    await owner.delete(`/vehicles/${id}`);
    await fleet.addVehicle({ trackerId });
    expect((await owner.post(`/vehicles/${id}/restore`)).body.tracker).toBeNull();
  });

  it('comes back without a driver who left, or a tracker that was removed', async () => {
    const { id: usualDriverId } = await fleet.addDriver();
    const trackerId = await seedTracker(db, { uniqueId: 'phone-1' });
    const { id } = await fleet.addVehicle({ usualDriverId, trackerId });
    await owner.delete(`/vehicles/${id}`);
    await owner.delete(`/drivers/${usualDriverId}`);
    await owner.delete(`/trackers/${trackerId}`);
    expect((await owner.post(`/vehicles/${id}/restore`)).body).toMatchObject({
      usualDriver: null,
      tracker: null,
    });
    const restored = await owner.post(`/trackers/${trackerId}/restore`);
    expect(restored.body.vehicle).toBeNull();
  });

  it('frees the ID and the plate, and refuses Undo when they were used again', async () => {
    const { id } = await fleet.addVehicle({ name: 'TRK-1', plate: 'TA 1' });
    await owner.delete(`/vehicles/${id}`);
    const { id: other } = await fleet.addVehicle({ name: 'TRK-2', plate: 'TA 1' });
    const restore = () => owner.post(`/vehicles/${id}/restore`);
    expect(await restore()).toMatchObject(
      conflict('VEHICLE_PLATE_TAKEN', { vehicleName: 'TRK-2' }),
    );
    await owner.delete(`/vehicles/${other}`);
    await fleet.addVehicle({ name: 'TRK-1' });
    expect(await restore()).toMatchObject(conflict('VEHICLE_NAME_TAKEN'));
  });
});

describe('papers', () => {
  it('stores a scan apart from its date', async () => {
    const { id } = await fleet.addVehicle();
    const path = `/vehicles/${id}/papers/fitness/file`;
    const { status, body } = await owner.upload(path, await jpeg());
    expect([status, body.papers[1]]).toMatchObject([200, { status: 'missing', hasFile: true }]);
    await patch(id, { papers: { fitness: inDays(50) } });
    const file = await owner.download(path);
    expect(file.headers).toMatchObject({
      'content-type': 'image/webp',
      'cache-control': 'no-store',
      'x-content-type-options': 'nosniff',
    });
    expect((await owner.delete(path)).status).toBe(204);
    expect((await read(id)).papers[1]).toMatchObject({ status: 'valid', hasFile: false });
    expect((await owner.get(path)).status).toBe(404);
  });

  it('serves a PDF as a download, unchanged', async () => {
    const { id } = await fleet.addVehicle();
    const path = `/vehicles/${id}/papers/insurance/file`;
    const pdf = Buffer.from('%PDF-1.7 the policy');
    await owner.upload(path, pdf, 'policy.pdf');
    const file = await owner.download(path);
    expect(file.headers).toMatchObject({
      'content-type': 'application/pdf',
      'content-disposition': 'attachment',
    });
    expect((file.body as Buffer).equals(pdf)).toBe(true);
  });

  it('refuses a kind of paper that does not exist', async () => {
    const { id } = await fleet.addVehicle();
    expect((await owner.get(`/vehicles/${id}/papers/passport/file`)).status).toBe(400);
  });
});

describe('access', () => {
  it('finds nothing of another company, and cannot use what is theirs', async () => {
    const other = await signedIn('other@example.com', { companyId: COMPANY_B });
    const { id } = await fleet.addVehicle();
    const paper = `/vehicles/${id}/papers/fitness/file`;
    await owner.upload(paper, await jpeg());
    expect((await other.get('/vehicles')).body.counts.all).toBe(0);
    const maintenance = { reason: 'Brakes', expectedBackOn: inDays(2) };
    const answers = [
      await other.get(`/vehicles/${id}`),
      await other.patch(`/vehicles/${id}`, { model: 'Mine' }),
      await other.delete(`/vehicles/${id}`),
      await other.post(`/vehicles/${id}/restore`),
      await other.get(`/vehicles/${id}/drivers`),
      await other.get(`/vehicles/${id}/trips`),
      await other.get(`/vehicles/${id}/maintenance`),
      await other.post(`/vehicles/${id}/maintenance`, maintenance),
      await other.post(`/vehicles/${id}/return-to-service`),
      await other.upload(paper, await jpeg()),
      await other.get(paper),
      await other.delete(paper),
    ];
    const theirs = await Fleet.of(other);
    const { id: driverId } = await fleet.addDriver();
    const trackerId = await seedTracker(db, { uniqueId: 'phone-1' });
    for (const part of [{ depotId: fleet.depotId }, { usualDriverId: driverId }, { trackerId }]) {
      answers.push(await other.post('/vehicles', theirs.vehicleBody(part)));
    }
    expect(answers.map(({ status }) => status)).toEqual(answers.map(() => 404));
    expect((await other.get('/vehicles')).body.counts.all).toBe(0);
  });

  it('lets a dispatcher read, without tracker numbers, and change nothing', async () => {
    const dispatcher = await signedIn('dispatcher@example.com', { role: 'dispatcher' });
    const { id: usualDriverId } = await fleet.addDriver({ phoneNumber: '555-0112' });
    const trackerId = await seedTracker(db, { uniqueId: 'secret-number' });
    const { id } = await fleet.addVehicle({ usualDriverId, trackerId });
    const paper = `/vehicles/${id}/papers/fitness/file`;
    await owner.upload(paper, await jpeg());
    for (const path of ['', `/${id}`, `/${id}/trips`, `/${id}/drivers`, `/${id}/maintenance`]) {
      const { status, text } = await dispatcher.get(`/vehicles${path}`);
      expect(status).toBe(200);
      expect(text).not.toContain('secret-number');
    }
    expect((await dispatcher.get(`/vehicles/${id}`)).body).toMatchObject({
      tracker: { numberEnd: 'mber' },
      usualDriver: { phoneNumber: '555-0112' },
    });
    expect((await dispatcher.get(paper)).status).toBe(200);
    const maintenance = { reason: 'Brakes', expectedBackOn: inDays(2) };
    const answers = [
      await dispatcher.post('/vehicles', fleet.vehicleBody()),
      await dispatcher.get('/vehicles/next-name?type=truck'),
      await dispatcher.patch(`/vehicles/${id}`, { usualDriverId: null }),
      await dispatcher.delete(`/vehicles/${id}`),
      await dispatcher.post(`/vehicles/${id}/restore`),
      await dispatcher.post(`/vehicles/${id}/maintenance`, maintenance),
      await dispatcher.post(`/vehicles/${id}/return-to-service`),
      await dispatcher.upload(paper, await jpeg()),
      await dispatcher.delete(paper),
    ];
    expect(answers.map(({ body }) => body.error?.code)).toEqual(
      answers.map(() => 'ROLE_NOT_ALLOWED'),
    );
  });
});
