import type { INestApplication } from '@nestjs/common';
import type { Driver, DriverList } from '@tracker/types/drivers';
import type { VehicleDetails } from '@tracker/types/vehicles';
import sharp from 'sharp';
import { testConfig } from '@test/utils/config';
import { COMPANY_B, resetDb, seedTrip, testDb } from '@test/utils/database';
import { depotBody, Fleet, inDays, jpeg, UNKNOWN_ID } from '@test/utils/fleet';
import { Browser, signedIn as signIn, type Person } from '@test/utils/people';
import { startApi } from '@test/utils/start-api';

const db = testDb();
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
const list = async (query = '') => (await owner.get(`/drivers${query}`)).body as DriverList;
const names = async (query = '') => (await list(query)).data.map(({ name }) => name);
const read = async (id: string) => (await owner.get(`/drivers/${id}`)).body as Driver;
const vehicle = async (id: string) => (await owner.get(`/vehicles/${id}`)).body as VehicleDetails;
const conflict = (code: string, params: object = {}) => ({
  status: 409,
  body: { error: { code, params } },
});

describe('records', () => {
  it('adds a driver and lists them', async () => {
    const licenseExpiresOn = inDays(400);
    const driver = await fleet.addDriver({ phoneNumber: '555-0112', licenseExpiresOn });
    expect(driver).toEqual({
      id: expect.any(String),
      name: 'Karim Uddin',
      phoneNumber: '555-0112',
      emergencyContact: null,
      depot: { id: fleet.depotId, name: 'North' },
      license: { type: 'heavy', number: 'DL-2012', expiresOn: licenseExpiresOn, status: 'valid' },
      photoUrl: null,
      duty: 'free',
      usualVehicle: null,
      trip: null,
      openTrips: 0,
      nextTripToday: null,
    });
    expect((await list()).data).toEqual([driver]);
  });

  it('names every missing field', async () => {
    const { status, body } = await owner.post('/drivers', {});
    expect(status).toBe(400);
    expect(Object.keys(body.error.fields).sort()).toEqual(
      ['depotId', 'licenseExpiresOn', 'licenseNumber', 'licenseType', 'name', 'phoneNumber'].sort(),
    );
  });

  it('refuses a phone number in use, however it is written, and says whose it is', async () => {
    await fleet.addDriver({ phoneNumber: '555-0112', name: 'Karim' });
    const other = await fleet.addDriver({ name: 'Rahim' });
    const taken = conflict('DRIVER_PHONE_TAKEN', { driverName: 'Karim' });
    const body = fleet.driverBody({ phoneNumber: '555 0112' });
    expect(await owner.post('/drivers', body)).toMatchObject(taken);
    expect(await owner.patch(`/drivers/${other.id}`, { phoneNumber: '(555) 0112' })).toMatchObject(
      taken,
    );
  });

  it('changes only what is sent', async () => {
    const driver = await fleet.addDriver({ emergencyContact: '555-0212' });
    const { body } = await owner.patch(`/drivers/${driver.id}`, { name: 'New Name' });
    expect(body).toEqual({ ...driver, name: 'New Name' });
    const cleared = await owner.patch(`/drivers/${driver.id}`, { emergencyContact: null });
    expect(cleared.body.emergencyContact).toBeNull();
    expect((await owner.patch(`/drivers/${driver.id}`, {})).status).toBe(400);
  });

  it.each([
    [-1, 'expired'],
    [0, 'expiring'],
    [30, 'expiring'],
    [31, 'valid'],
  ])('shows a license with %i days left as %s', async (days, status) => {
    const { license } = await fleet.addDriver({ licenseExpiresOn: inDays(days) });
    expect(license.status).toBe(status);
  });
});

describe('the list', () => {
  it('filters by tab, and counts every tab whichever is open', async () => {
    const { id: vehicleId } = await fleet.addVehicle();
    const { id: driverId } = await fleet.addDriver({ name: 'A on the road' });
    await seedTrip(db, { vehicleId, driverId, stage: 'onTheRoad' });
    await fleet.addDriver({ name: 'B free', licenseExpiresOn: inDays(5) });
    const { id: waiting } = await fleet.addDriver({ name: 'E scheduled' });
    await seedTrip(db, { vehicleId, driverId: waiting });
    await seedTrip(db, { vehicleId, driverId: waiting, stage: 'ended' });
    const onLeave = await fleet.addDriver({ name: 'C leave' });
    const absent = await fleet.addDriver({ name: 'D absent', licenseExpiresOn: inDays(-5) });
    await owner.patch(`/drivers/${onLeave.id}`, { away: 'onLeave' });
    await owner.patch(`/drivers/${absent.id}`, { away: 'absent' });
    const counts = { all: 5, onTheRoad: 1, free: 2, onLeave: 1, absent: 1, licenseExpiring: 2 };
    const tabs = {
      onTheRoad: ['A on the road'],
      free: ['B free', 'E scheduled'],
      onLeave: ['C leave'],
      absent: ['D absent'],
      licenseExpiring: ['B free', 'D absent'],
    };
    for (const [show, expected] of Object.entries(tabs)) {
      const page = await list(`?show=${show}`);
      expect(page.data.map(({ name }) => name)).toEqual(expected);
      expect(page.pagination.total).toBe(expected.length);
      expect(page.counts).toEqual(counts);
    }
  });

  it('searches name, phone and vehicle, and filters by depot', async () => {
    const { body: port } = await owner.post('/depots', depotBody({ name: 'Port' }));
    const { id: vehicleId } = await fleet.addVehicle({ name: 'VAN-2003' });
    const karim = await fleet.addDriver({ name: 'Karim', phoneNumber: '555-0112' });
    const rahim = await fleet.addDriver({
      name: 'Rahim',
      phoneNumber: '555-0999',
      depotId: port.id,
      usualVehicleId: vehicleId,
    });
    await seedTrip(db, { vehicleId, driverId: karim.id });
    await seedTrip(db, { vehicleId, driverId: rahim.id, stage: 'ended' });
    expect(await names('?q=kar')).toEqual(['Karim']);
    expect(await names('?q=0999')).toEqual(['Rahim']);
    expect(await names('?q=van-2003')).toEqual(['Karim']);
    expect(await names('?q=%25')).toEqual([]);
    expect(await names(`?depotId=${port.id}`)).toEqual(['Rahim']);
    expect((await list(`?depotId=${port.id}`)).counts.all).toBe(1);
  });

  it('comes in pages', async () => {
    for (const name of ['A', 'B', 'C']) await fleet.addDriver({ name });
    const page = await list('?page=2&limit=2');
    expect(page.data.map(({ name }) => name)).toEqual(['C']);
    expect(page.pagination).toEqual({ page: 2, limit: 2, total: 3 });
  });
});

describe('trips', () => {
  const minutes = (count: number) => new Date(Date.now() + count * 60_000);

  it('shows the one on the road, then the one that leaves next', async () => {
    const { id: vehicleId } = await fleet.addVehicle({ name: 'TRK-1' });
    const { id: otherId } = await fleet.addVehicle({ name: 'TRK-2' });
    const { id: driverId } = await fleet.addDriver();
    await seedTrip(db, { vehicleId, driverId, stage: 'ended', departsAt: minutes(-600) });
    await seedTrip(db, { vehicleId, driverId, departsAt: minutes(9000) });
    const next = await seedTrip(db, { vehicleId: otherId, driverId, departsAt: minutes(5000) });
    const departsAt = minutes(5000);
    expect(await read(driverId)).toMatchObject({
      duty: 'free',
      openTrips: 2,
      trip: { id: next, stage: 'scheduled', vehicle: { id: otherId, name: 'TRK-2' } },
    });
    const now = await seedTrip(db, {
      vehicleId,
      driverId,
      stage: 'onTheRoad',
      departsAt,
      places: ['Mill Gate', 'Brick Yard', 'Port Depot'],
    });
    expect(await read(driverId)).toMatchObject({
      duty: 'onTheRoad',
      openTrips: 3,
      trip: {
        id: now,
        stage: 'onTheRoad',
        from: 'Mill Gate',
        to: 'Port Depot',
        departsAt: departsAt.toISOString(),
        dueAt: new Date(departsAt.getTime() + 2 * 3_600_000).toISOString(),
        vehicle: { id: vehicleId, name: 'TRK-1' },
      },
    });
  });

  it('keeps the trips of a driver who is away, and says when one leaves today', async () => {
    // Midnight in Dhaka is 18:00 in UTC, so the database's own day would be the wrong one.
    const start = Date.parse(`${inDays(0)}T00:00:00+06:00`);
    const at = (ms: number) => new Date(start + ms);
    const day = 86_400_000;
    const { id: vehicleId } = await fleet.addVehicle();
    const { id: driverId } = await fleet.addDriver();
    await owner.patch(`/drivers/${driverId}`, { away: 'absent' });
    await seedTrip(db, { vehicleId, driverId, departsAt: at(day) });
    await seedTrip(db, { vehicleId, driverId, departsAt: at(-1) });
    expect(await read(driverId)).toMatchObject({
      duty: 'absent',
      openTrips: 2,
      nextTripToday: null,
    });
    await seedTrip(db, { vehicleId, driverId, departsAt: at(day - 1) });
    expect((await read(driverId)).nextTripToday).toBe(at(day - 1).toISOString());
    await seedTrip(db, { vehicleId, driverId, departsAt: at(0) });
    expect((await read(driverId)).nextTripToday).toBe(at(0).toISOString());
  });
});

describe('the usual vehicle', () => {
  it('becomes the only one of the driver, and replaces the usual driver it had', async () => {
    const first = await fleet.addVehicle({ name: 'TRK-1' });
    const second = await fleet.addVehicle({ name: 'TRK-2' });
    const driver = await fleet.addDriver({ name: 'Karim', usualVehicleId: first.id });
    expect(driver).toMatchObject({ duty: 'free', usualVehicle: { id: first.id, name: 'TRK-1' } });
    const other = await fleet.addDriver({ name: 'Rahim', usualVehicleId: second.id });
    // From the side of the vehicle, a driver can have several.
    const third = await fleet.addVehicle({ name: 'TRK-3', usualDriverId: driver.id });
    expect((await read(driver.id)).usualVehicle).toMatchObject({ name: 'TRK-1' });

    const { body } = await owner.patch(`/drivers/${driver.id}`, { usualVehicleId: second.id });
    expect(body.usualVehicle).toEqual({ id: second.id, name: 'TRK-2' });
    expect((await read(other.id)).usualVehicle).toBeNull();
    for (const { id } of [first, third]) expect((await vehicle(id)).usualDriver).toBeNull();
    await owner.patch(`/drivers/${driver.id}`, { usualVehicleId: null });
    expect((await vehicle(second.id)).usualDriver).toBeNull();
  });

  it('stays when the driver is away', async () => {
    const { id: vehicleId } = await fleet.addVehicle();
    const { id } = await fleet.addDriver({ usualVehicleId: vehicleId });
    const { body } = await owner.patch(`/drivers/${id}`, { away: 'absent' });
    expect(body).toMatchObject({ duty: 'absent', usualVehicle: { id: vehicleId } });
  });

  it('saves nothing of a new driver whose vehicle is refused', async () => {
    const body = fleet.driverBody({ usualVehicleId: UNKNOWN_ID });
    expect((await owner.post('/drivers', body)).status).toBe(404);
    expect(await names()).toEqual([]);
  });
});

it('lists each trip a driver drove, the latest first, but not the usual vehicle', async () => {
  const usual = await fleet.addVehicle({ name: 'TRK-9' });
  const now = await fleet.addVehicle({ name: 'TRK-1' });
  const before = await fleet.addVehicle({ name: 'TRK-0' });
  const { id } = await fleet.addDriver({ usualVehicleId: usual.id });
  const ago = (hours: number) => new Date(Date.now() - hours * 3_600_000);
  const [first, second] = [ago(30), ago(9)];
  for (const departsAt of [first, second]) {
    await seedTrip(db, { vehicleId: before.id, driverId: id, stage: 'ended', departsAt });
  }
  await seedTrip(db, { vehicleId: now.id, driverId: id, stage: 'onTheRoad' });
  await seedTrip(db, { vehicleId: usual.id, driverId: id, departsAt: ago(-5) });
  expect((await owner.get(`/drivers/${id}/trips`)).body).toMatchObject({
    pagination: { total: 4 },
    data: [
      { vehicle: { name: 'TRK-9' }, stage: 'scheduled' },
      { vehicle: { name: 'TRK-1' }, stage: 'onTheRoad' },
      { vehicle: { name: 'TRK-0' }, startedAt: second.toISOString() },
      { vehicle: { name: 'TRK-0' }, startedAt: first.toISOString() },
    ],
  });
  expect((await owner.get(`/drivers/${id}/vehicles`)).body).toMatchObject({
    pagination: { total: 3 },
    data: [
      { vehicle: { name: 'TRK-1' }, drivingNow: true },
      { vehicle: { name: 'TRK-0' }, drivingNow: false, startedAt: second.toISOString() },
      { vehicle: { name: 'TRK-0' }, drivingNow: false, startedAt: first.toISOString() },
    ],
  });
});

describe('removing', () => {
  it('leaves the lists, the vehicle and the trips, and Undo brings all back', async () => {
    const { id: vehicleId } = await fleet.addVehicle();
    const { id } = await fleet.addDriver({ usualVehicleId: vehicleId });
    await seedTrip(db, { vehicleId, driverId: id });
    const driver = await read(id);
    expect((await vehicle(vehicleId)).trip?.driver?.id).toBe(id);
    expect((await owner.delete(`/drivers/${id}`)).status).toBe(204);
    expect(await names()).toEqual([]);
    expect((await owner.get(`/drivers/${id}`)).status).toBe(404);
    expect(await vehicle(vehicleId)).toMatchObject({
      usualDriver: null,
      openTrips: 1,
      trip: { driver: null },
    });
    expect((await owner.delete(`/drivers/${id}`)).status).toBe(404);
    const { status, body } = await owner.post(`/drivers/${id}/restore`);
    expect([status, body]).toEqual([200, driver]);
  });

  it('comes back without the vehicle when another driver is the usual one now', async () => {
    const { id: vehicleId } = await fleet.addVehicle();
    const { id } = await fleet.addDriver({ usualVehicleId: vehicleId });
    await owner.delete(`/drivers/${id}`);
    await fleet.addDriver({ usualVehicleId: vehicleId });
    expect((await owner.post(`/drivers/${id}/restore`)).body.usualVehicle).toBeNull();
  });

  it('frees the phone number, and refuses Undo when it was used again', async () => {
    const { id } = await fleet.addDriver({ phoneNumber: '555-0112' });
    await owner.delete(`/drivers/${id}`);
    await fleet.addDriver({ name: 'Rahim', phoneNumber: '555-0112' });
    expect(await owner.post(`/drivers/${id}/restore`)).toMatchObject(
      conflict('DRIVER_PHONE_TAKEN', { driverName: 'Rahim' }),
    );
  });
});

describe('the photo', () => {
  it('is stored, served and replaced under a new address', async () => {
    const { id } = await fleet.addDriver();
    const { status, body } = await owner.upload(`/drivers/${id}/photo`, await jpeg());
    expect([status, body.photoUrl]).toEqual([
      200,
      expect.stringMatching(new RegExp(`^/api/v1/drivers/${id}/photo\\?v=[0-9a-f-]{36}$`)),
    ]);
    const photo = await owner.download(body.photoUrl.replace('/api/v1', ''));
    expect(photo.status).toBe(200);
    expect(photo.headers).toMatchObject({
      'content-type': 'image/webp',
      'cache-control': 'private, max-age=86400',
      'x-content-type-options': 'nosniff',
    });
    expect(await sharp(photo.body as Buffer).metadata()).toMatchObject({ width: 512, height: 512 });
    const again = await owner.upload(`/drivers/${id}/photo`, await jpeg());
    expect(again.body.photoUrl).not.toBe(body.photoUrl);
  });

  it('can be removed', async () => {
    const { id } = await fleet.addDriver();
    await owner.upload(`/drivers/${id}/photo`, await jpeg());
    expect((await owner.delete(`/drivers/${id}/photo`)).status).toBe(204);
    expect((await read(id)).photoUrl).toBeNull();
    expect((await owner.get(`/drivers/${id}/photo`)).status).toBe(404);
  });

  it('refuses what is not a photo, whatever its name says', async () => {
    const { id } = await fleet.addDriver();
    const refused = { status: 415, body: { error: { code: 'FILE_TYPE_NOT_ALLOWED' } } };
    const upload = (text: string) => owner.upload(`/drivers/${id}/photo`, Buffer.from(text));
    expect(await upload('just text')).toMatchObject(refused);
    expect(await upload('%PDF-1.7')).toMatchObject(refused);
  });

  it('refuses a file over 10 MB, and a request without one', async () => {
    const { id } = await fleet.addDriver();
    const large = Buffer.alloc(10 * 1024 * 1024 + 1);
    expect(await owner.upload(`/drivers/${id}/photo`, large)).toMatchObject({
      status: 413,
      body: { error: { code: 'FILE_TOO_LARGE', params: { maxBytes: 10 * 1024 * 1024 } } },
    });
    const { status, body } = await owner.put(`/drivers/${id}/photo`);
    expect([status, Object.keys(body.error.fields)]).toEqual([400, ['file']]);
  });
});

describe('access', () => {
  it('finds nothing of another company', async () => {
    const other = await signedIn('other@example.com', { companyId: COMPANY_B });
    const { id } = await fleet.addDriver();
    await owner.upload(`/drivers/${id}/photo`, await jpeg());
    expect((await other.get('/drivers')).body.counts.all).toBe(0);
    const answers = [
      await other.get(`/drivers/${id}`),
      await other.patch(`/drivers/${id}`, { name: 'Mine' }),
      await other.delete(`/drivers/${id}`),
      await other.post(`/drivers/${id}/restore`),
      await other.get(`/drivers/${id}/vehicles`),
      await other.get(`/drivers/${id}/trips`),
      await other.upload(`/drivers/${id}/photo`, await jpeg()),
      await other.get(`/drivers/${id}/photo`),
      await other.delete(`/drivers/${id}/photo`),
      await other.post('/drivers', fleet.driverBody()),
    ];
    expect(answers.map(({ status }) => status)).toEqual(answers.map(() => 404));
    const { id: vehicleId } = await fleet.addVehicle();
    const theirs = await Fleet.of(other);
    const body = theirs.driverBody({ usualVehicleId: vehicleId });
    expect((await other.post('/drivers', body)).status).toBe(404);
  });

  it('lets a dispatcher read, and change nothing', async () => {
    const dispatcher = await signedIn('dispatcher@example.com', { role: 'dispatcher' });
    const { id } = await fleet.addDriver();
    await owner.upload(`/drivers/${id}/photo`, await jpeg());
    for (const path of ['', `/${id}`, `/${id}/trips`, `/${id}/vehicles`, `/${id}/photo`]) {
      expect((await dispatcher.get(`/drivers${path}`)).status, path).toBe(200);
    }
    expect((await dispatcher.get(`/drivers/${id}`)).body).toEqual(await read(id));
    const answers = [
      await dispatcher.post('/drivers', fleet.driverBody()),
      await dispatcher.patch(`/drivers/${id}`, { away: 'absent' }),
      await dispatcher.delete(`/drivers/${id}`),
      await dispatcher.post(`/drivers/${id}/restore`),
      await dispatcher.upload(`/drivers/${id}/photo`, await jpeg()),
      await dispatcher.delete(`/drivers/${id}/photo`),
    ];
    expect(answers.map(({ body }) => body.error?.code)).toEqual(
      answers.map(() => 'ROLE_NOT_ALLOWED'),
    );
  });

  it('shows no photo without a session', async () => {
    const { id } = await fleet.addDriver();
    await owner.upload(`/drivers/${id}/photo`, await jpeg());
    expect((await new Browser(app).get(`/drivers/${id}/photo`)).status).toBe(401);
  });
});
