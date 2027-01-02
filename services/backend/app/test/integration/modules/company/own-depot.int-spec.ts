import type { INestApplication } from '@nestjs/common';
import type { Driver, DriverList } from '@tracker/types/drivers';
import type { Tracker } from '@tracker/types/trackers';
import type { VehicleDetails } from '@tracker/types/vehicles';
import type { Response } from 'supertest';
import { testConfig } from '@test/utils/config';
import { resetDb, seedTracker, seedVehicle, testDb } from '@test/utils/database';
import { depotBody, Fleet, inDays, jpeg } from '@test/utils/fleet';
import { signedIn, type Browser } from '@test/utils/people';
import { startApi } from '@test/utils/start-api';

const db = testDb();
let app: INestApplication;
let owner: Browser;
/** Manages North only. */
let manager: Browser;
let north: Fleet;
let port: Fleet;

beforeAll(async () => {
  app = await startApi(testConfig);
});
beforeEach(async () => {
  await resetDb(db);
  owner = await signedIn(db, app, 'owner@example.com');
  north = await Fleet.of(owner);
  const { body } = await owner.post('/depots', depotBody({ name: 'Port' }));
  port = new Fleet(owner, body.id as string);
  const { depotId } = north;
  manager = await signedIn(db, app, 'manager@example.com', {
    role: 'manager',
    depotIds: [depotId],
  });
});
afterAll(async () => {
  await app.close();
  await db.$client.end();
});

const codes = (answers: Response[]) =>
  answers.map(({ body }) => (body as { error?: { code: string } }).error?.code);
const expectRefused = (answers: Response[]) =>
  expect(codes(answers)).toEqual(answers.map(() => 'DEPOT_NOT_ALLOWED'));
const maintenance = () => ({ reason: 'Brakes', expectedBackOn: inDays(2) });
const vehicle = async (id: string) => (await owner.get(`/vehicles/${id}`)).body as VehicleDetails;
const tracker = async (id: string) => (await owner.get(`/trackers/${id}`)).body as Tracker;

describe('another depot', () => {
  it('shows everything', async () => {
    const { id: vehicleId } = await port.addVehicle();
    const { id: driverId } = await port.addDriver();
    expect((await manager.get(`/vehicles/${vehicleId}`)).status).toBe(200);
    expect((await manager.get(`/drivers/${driverId}`)).status).toBe(200);
    expect((await manager.get('/vehicles')).body.counts.all).toBe(1);
    expect((await manager.get('/depots')).body.data).toHaveLength(2);
  });

  it('refuses every change to a vehicle', async () => {
    const { id } = await port.addVehicle();
    const before = await vehicle(id);
    const { id: removed } = await port.addVehicle();
    await owner.delete(`/vehicles/${removed}`);
    const paper = `/vehicles/${id}/papers/fitness/file`;
    expectRefused([
      await manager.post('/vehicles', port.vehicleBody()),
      await manager.patch(`/vehicles/${id}`, { model: 'New' }),
      await manager.patch(`/vehicles/${id}`, { depotId: north.depotId }),
      await manager.post(`/vehicles/${id}/maintenance`, maintenance()),
      await manager.post(`/vehicles/${id}/return-to-service`),
      await manager.upload(paper, await jpeg()),
      await manager.delete(paper),
      await manager.delete(`/vehicles/${id}`),
      await manager.post(`/vehicles/${removed}/restore`),
    ]);
    expect(await vehicle(id)).toEqual(before);
    expect((await owner.get(`/vehicles/${removed}`)).status).toBe(404);
  });

  it('refuses every change to a driver', async () => {
    const driver = await port.addDriver();
    const { id: removed } = await port.addDriver();
    await owner.delete(`/drivers/${removed}`);
    const path = `/drivers/${driver.id}`;
    expectRefused([
      await manager.post('/drivers', port.driverBody()),
      await manager.patch(path, { away: 'absent' }),
      await manager.patch(path, { depotId: north.depotId }),
      await manager.upload(`${path}/photo`, await jpeg()),
      await manager.delete(`${path}/photo`),
      await manager.delete(path),
      await manager.post(`/drivers/${removed}/restore`),
    ]);
    expect((await owner.get(path)).body as Driver).toEqual(driver);
    expect((await owner.get(`/drivers/${removed}`)).status).toBe(404);
  });

  it('refuses every change to the tracker of a vehicle', async () => {
    const id = await seedTracker(db, { uniqueId: 'port-1' });
    const spare = await seedTracker(db, { uniqueId: 'spare-1' });
    const { id: vehicleId } = await port.addVehicle({ trackerId: id });
    const { id: own } = await north.addVehicle();
    const before = await tracker(id);
    expect(before.depotId).toBe(port.depotId);
    const path = `/trackers/${id}`;
    expectRefused([
      await manager.patch(path, { faulty: true }),
      await manager.put(`${path}/vehicle`, { vehicleId: null }),
      await manager.put(`${path}/vehicle`, { vehicleId: own }),
      await manager.post(`${path}/replace`, { trackerId: spare }),
      // Refused before the GPS gateway is asked, which does not run here.
      await manager.post(`${path}/renew-number`),
      await manager.delete(path),
      await manager.put(`/trackers/${spare}/vehicle`, { vehicleId }),
    ]);
    expect(await tracker(id)).toEqual(before);
  });

  it('refuses to restore a tracker that would return to its vehicle', async () => {
    const id = await seedTracker(db, { uniqueId: 'port-1' });
    const { id: vehicleId } = await port.addVehicle({ trackerId: id });
    await owner.delete(`/trackers/${id}`);
    expectRefused([await manager.post(`/trackers/${id}/restore`)]);
    expect((await owner.get(`/trackers/${id}`)).status).toBe(404);
    expect((await vehicle(vehicleId)).tracker).toBeNull();
  });
});

describe('links between depots', () => {
  it('refuses a driver or a vehicle from elsewhere, and changes nothing', async () => {
    const { id: truck } = await north.addVehicle();
    const { id: driver } = await north.addDriver();
    const { id: theirTruck } = await port.addVehicle();
    const { id: theirDriver } = await port.addDriver();
    expectRefused([
      await manager.patch(`/vehicles/${truck}`, { model: 'New', usualDriverId: theirDriver }),
      await manager.post('/vehicles', north.vehicleBody({ usualDriverId: theirDriver })),
      await manager.patch(`/drivers/${driver}`, { usualVehicleId: theirTruck }),
      await manager.post('/drivers', north.driverBody({ usualVehicleId: theirTruck })),
    ]);
    expect(await vehicle(truck)).toMatchObject({ model: 'Isuzu FVR', usualDriver: null });
    const { data } = (await owner.get('/drivers')).body as DriverList;
    expect(data.map(({ usualVehicle }) => usualVehicle)).toEqual([null, null]);
  });

  it('lets a manager take a driver from elsewhere off their own vehicle', async () => {
    const { id: usualDriverId } = await port.addDriver();
    const { id } = await north.addVehicle({ usualDriverId });
    expect((await manager.patch(`/vehicles/${id}`, { usualDriverId: null })).status).toBe(200);
  });
});

describe('the own depot', () => {
  it('allows every change to vehicles and drivers, but not moving them away', async () => {
    const { body: truck } = await manager.post('/vehicles', north.vehicleBody());
    const { body: driver } = await manager.post('/drivers', north.driverBody());
    const path = `/vehicles/${truck.id}`;
    const answers = [
      await manager.patch(path, { usualDriverId: driver.id, depotId: north.depotId }),
      await manager.post(`${path}/maintenance`, maintenance()),
      await manager.post(`${path}/return-to-service`),
      await manager.delete(path),
      await manager.post(`${path}/restore`),
      await manager.patch(`/drivers/${driver.id}`, { usualVehicleId: truck.id }),
      await manager.delete(`/drivers/${driver.id}`),
      await manager.post(`/drivers/${driver.id}/restore`),
    ];
    expect(codes(answers)).toEqual(answers.map(() => undefined));
    expectRefused([
      await manager.patch(path, { depotId: port.depotId }),
      await manager.patch(`/drivers/${driver.id}`, { depotId: port.depotId }),
    ]);
  });

  it('allows a tracker that is on no vehicle, and one on an own vehicle', async () => {
    const id = await seedTracker(db, { uniqueId: 'free-1' });
    const { id: vehicleId } = await north.addVehicle();
    const answers = [
      await manager.patch(`/trackers/${id}`, { phoneNumber: '555-0101' }),
      await manager.put(`/trackers/${id}/vehicle`, { vehicleId }),
      await manager.delete(`/trackers/${id}`),
      await manager.post(`/trackers/${id}/restore`),
    ];
    expect(codes(answers)).toEqual(answers.map(() => undefined));
    expect(await tracker(id)).toMatchObject({ vehicle: { id: vehicleId }, number: 'free-1' });
  });

  it('does not include a vehicle without a depot', async () => {
    const { vehicleId, trackerId } = await seedVehicle(db, { uniqueId: 'old-1' });
    expectRefused([
      await manager.patch(`/vehicles/${vehicleId}`, { model: 'New' }),
      await manager.patch(`/trackers/${trackerId}`, { faulty: true }),
    ]);
  });
});

it('leaves a manager without a depot free to change and move everything', async () => {
  const everywhere = await signedIn(db, app, 'all@example.com', { role: 'manager' });
  const { id } = await port.addVehicle();
  const { id: usualDriverId } = await north.addDriver();
  const change = { depotId: north.depotId, usualDriverId };
  expect((await everywhere.patch(`/vehicles/${id}`, change)).status).toBe(200);
});

describe('a manager of two depots', () => {
  let both: Browser;
  let hill: Fleet;
  beforeEach(async () => {
    const depotIds = [north.depotId, port.depotId];
    both = await signedIn(db, app, 'both@example.com', { role: 'manager', depotIds });
    const { body } = await owner.post('/depots', depotBody({ name: 'Hill' }));
    hill = new Fleet(owner, body.id as string);
  });

  it('changes records in both, moves them, and links across', async () => {
    const { id: truck } = await north.addVehicle();
    const { id: driver } = await port.addDriver();
    const trackerId = await seedTracker(db, { uniqueId: 'free-1' });
    const answers = [
      await both.patch(`/vehicles/${truck}`, { usualDriverId: driver }),
      await both.patch(`/vehicles/${truck}`, { depotId: port.depotId }),
      await both.patch(`/drivers/${driver}`, { depotId: north.depotId }),
      await both.put(`/trackers/${trackerId}/vehicle`, { vehicleId: truck }),
      await both.post('/vehicles', port.vehicleBody()),
    ];
    expect(codes(answers)).toEqual(answers.map(() => undefined));
    expect(await vehicle(truck)).toMatchObject({
      depot: { id: port.depotId },
      usualDriver: { id: driver },
      tracker: { id: trackerId },
    });
  });

  it('is refused in a third one', async () => {
    const { id: truck } = await hill.addVehicle();
    const { id: own } = await north.addVehicle();
    expectRefused([
      await both.patch(`/vehicles/${truck}`, { model: 'New' }),
      await both.patch(`/vehicles/${own}`, { depotId: hill.depotId }),
      await both.post('/drivers', hill.driverBody()),
      await both.patch(`/drivers/${(await north.addDriver()).id}`, { usualVehicleId: truck }),
    ]);
  });

  it('lists the vehicles and drivers of both, as the forms ask for them', async () => {
    for (const fleet of [north, port, hill]) {
      await fleet.addVehicle();
      await fleet.addDriver();
    }
    const query = `?depotId=${north.depotId}&depotId=${port.depotId}`;
    expect((await both.get(`/vehicles${query}`)).body.pagination.total).toBe(2);
    expect((await both.get(`/drivers${query}`)).body.counts.all).toBe(2);
    expect((await both.get(`/drivers?depotId=${hill.depotId}`)).body.counts.all).toBe(1);
    expect((await both.get('/drivers?depotId=north')).status).toBe(400);
  });
});
