import { setTimeout } from 'node:timers/promises';
import type { INestApplication } from '@nestjs/common';
import type { Driver, DriverList } from '@tracker/types/drivers';
import type { VehicleDetails } from '@tracker/types/vehicles';
import sharp from 'sharp';
import type { Response } from 'supertest';
import { changeFleet } from '@/db/fleet-change';
import { setDayVehicleOfDriver } from '@/modules/drivers/driver-links';
import type { ActiveCompany } from '@/modules/company/memberships';
import { testConfig } from '@test/utils/config';
import { COMPANY, COMPANY_B, resetDb, testDb } from '@test/utils/database';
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
      assignment: null,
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
    await fleet.addDriver({ name: 'A on duty', dayVehicleId: vehicleId });
    await fleet.addDriver({ name: 'B free', licenseExpiresOn: inDays(5) });
    const onLeave = await fleet.addDriver({ name: 'C leave' });
    const absent = await fleet.addDriver({ name: 'D absent', licenseExpiresOn: inDays(-5) });
    await owner.patch(`/drivers/${onLeave.id}`, { away: 'onLeave' });
    await owner.patch(`/drivers/${absent.id}`, { away: 'absent' });
    const counts = { all: 4, onDuty: 1, free: 1, onLeave: 1, absent: 1, licenseExpiring: 2 };
    const tabs = {
      onDuty: ['A on duty'],
      free: ['B free'],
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
    await fleet.addDriver({ name: 'Karim', phoneNumber: '555-0112', dayVehicleId: vehicleId });
    await fleet.addDriver({ name: 'Rahim', phoneNumber: '555-0999', depotId: port.id });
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

describe('the vehicle', () => {
  it('moves the driver to another vehicle, and keeps the history', async () => {
    const first = await fleet.addVehicle({ name: 'TRK-1' });
    const second = await fleet.addVehicle({ name: 'TRK-2' });
    const driver = await fleet.addDriver({ dayVehicleId: first.id });
    expect(driver).toMatchObject({
      duty: 'onDuty',
      assignment: { vehicle: { id: first.id, name: 'TRK-1' }, shift: 'day' },
    });
    await owner.patch(`/drivers/${driver.id}`, { dayVehicleId: second.id });
    expect((await vehicle(first.id)).dayDriver).toBeNull();
    expect((await vehicle(second.id)).dayDriver).toMatchObject({ id: driver.id });
    const { body } = await owner.get(`/drivers/${driver.id}/vehicles`);
    expect(body.pagination.total).toBe(2);
    expect(body.data).toMatchObject([
      { vehicle: { name: 'TRK-2' }, shift: 'day', until: null },
      { vehicle: { name: 'TRK-1' }, shift: 'day', until: body.data[0].from },
    ]);
  });

  it('refuses a vehicle that has another driver, and one in maintenance', async () => {
    const taken = await fleet.addVehicle();
    await fleet.addDriver({ name: 'Karim', dayVehicleId: taken.id });
    const { id } = await fleet.addDriver({ name: 'Rahim' });
    expect(await owner.patch(`/drivers/${id}`, { dayVehicleId: taken.id })).toMatchObject(
      conflict('VEHICLE_HAS_DRIVER', { driverName: 'Karim' }),
    );
    const broken = await fleet.addVehicle();
    const input = { reason: 'Brakes', expectedBackOn: inDays(2) };
    await owner.post(`/vehicles/${broken.id}/maintenance`, input);
    expect(await owner.patch(`/drivers/${id}`, { dayVehicleId: broken.id })).toMatchObject(
      conflict('VEHICLE_IN_MAINTENANCE'),
    );
  });

  it('refuses a day vehicle for a driver on a night shift', async () => {
    const { id } = await fleet.addDriver();
    await fleet.addVehicle({ name: 'TRK-1', nightDriverId: id });
    const { id: other } = await fleet.addVehicle();
    expect(await owner.patch(`/drivers/${id}`, { dayVehicleId: other })).toMatchObject(
      conflict('DRIVER_HAS_VEHICLE', { vehicleName: 'TRK-1' }),
    );
  });

  it('saves nothing of a new driver whose vehicle is refused', async () => {
    const body = fleet.driverBody({ dayVehicleId: UNKNOWN_ID });
    expect((await owner.post('/drivers', body)).status).toBe(404);
    expect(await names()).toEqual([]);
  });

  it('takes a driver who is away off their vehicle, and refuses to give them one', async () => {
    const { id: vehicleId } = await fleet.addVehicle();
    const { id } = await fleet.addDriver({ dayVehicleId: vehicleId });
    const { body } = await owner.patch(`/drivers/${id}`, { away: 'absent' });
    expect(body).toMatchObject({ duty: 'absent', assignment: null });
    expect((await vehicle(vehicleId)).dayDriver).toBeNull();
    const back = { dayVehicleId: vehicleId };
    expect(await owner.patch(`/drivers/${id}`, back)).toMatchObject(conflict('DRIVER_AWAY'));
    const available = await owner.patch(`/drivers/${id}`, { away: null, ...back });
    expect(available.body.duty).toBe('onDuty');
  });

  it('waits for a change that is being made, then sees it', async () => {
    const { id: vehicleId } = await fleet.addVehicle();
    const first = await fleet.addDriver({ name: 'Karim' });
    const second = await fleet.addDriver({ name: 'Rahim' });
    const everywhere: ActiveCompany = {
      id: COMPANY,
      name: '',
      memberId: '',
      role: 'owner',
      depotIds: null,
    };
    let answer: Promise<Response> | undefined;
    await changeFleet(db, COMPANY, async (tx) => {
      await setDayVehicleOfDriver(tx, everywhere, first.id, vehicleId, new Date());
      answer = owner.patch(`/drivers/${second.id}`, { dayVehicleId: vehicleId });
      // Long enough for the request to reach the database while this is not saved yet.
      await setTimeout(300);
    });
    expect(await answer).toMatchObject(conflict('VEHICLE_HAS_DRIVER', { driverName: 'Karim' }));
  });
});

describe('removing', () => {
  it('leaves the lists and the vehicle, and Undo brings both back', async () => {
    const { id: vehicleId } = await fleet.addVehicle();
    const driver = await fleet.addDriver({ dayVehicleId: vehicleId });
    expect((await owner.delete(`/drivers/${driver.id}`)).status).toBe(204);
    expect(await names()).toEqual([]);
    expect((await owner.get(`/drivers/${driver.id}`)).status).toBe(404);
    expect((await vehicle(vehicleId)).dayDriver).toBeNull();
    expect((await owner.delete(`/drivers/${driver.id}`)).status).toBe(404);
    const { status, body } = await owner.post(`/drivers/${driver.id}/restore`);
    expect([status, body]).toEqual([200, driver]);
  });

  it('comes back without the vehicle when another driver has it, or had it since', async () => {
    const { id: vehicleId } = await fleet.addVehicle();
    const { id } = await fleet.addDriver({ dayVehicleId: vehicleId });
    await owner.delete(`/drivers/${id}`);
    const other = await fleet.addDriver({ dayVehicleId: vehicleId });
    await owner.patch(`/drivers/${other.id}`, { dayVehicleId: null });
    expect((await owner.post(`/drivers/${id}/restore`)).body.assignment).toBeNull();
  });

  it('comes back without a vehicle that was removed, or went to maintenance', async () => {
    const removed = await fleet.addVehicle();
    const inWorkshop = await fleet.addVehicle();
    const first = await fleet.addDriver({ dayVehicleId: removed.id });
    const second = await fleet.addDriver({ dayVehicleId: inWorkshop.id });
    await owner.delete(`/drivers/${first.id}`);
    await owner.delete(`/drivers/${second.id}`);
    await owner.delete(`/vehicles/${removed.id}`);
    const input = { reason: 'Brakes', expectedBackOn: inDays(2) };
    await owner.post(`/vehicles/${inWorkshop.id}/maintenance`, input);
    for (const { id } of [first, second]) {
      expect((await owner.post(`/drivers/${id}/restore`)).body.assignment).toBeNull();
    }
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
      await other.upload(`/drivers/${id}/photo`, await jpeg()),
      await other.get(`/drivers/${id}/photo`),
      await other.delete(`/drivers/${id}/photo`),
      await other.post('/drivers', fleet.driverBody()),
    ];
    expect(answers.map(({ status }) => status)).toEqual(answers.map(() => 404));
    const { id: vehicleId } = await fleet.addVehicle();
    const theirs = await Fleet.of(other);
    const body = theirs.driverBody({ dayVehicleId: vehicleId });
    expect((await other.post('/drivers', body)).status).toBe(404);
  });

  it('lets a dispatcher read, and change nothing', async () => {
    const dispatcher = await signedIn('dispatcher@example.com', { role: 'dispatcher' });
    const { id } = await fleet.addDriver();
    await owner.upload(`/drivers/${id}/photo`, await jpeg());
    for (const path of ['', `/${id}`, `/${id}/vehicles`, `/${id}/photo`]) {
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
