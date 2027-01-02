// @vitest-environment jsdom
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import type { VehicleDetails, VehicleDriver } from '@tracker/types/vehicles';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  at,
  depot,
  driven,
  driver,
  failed,
  FakeFleet,
  inDays,
  listed,
  paper,
  trip,
  uuid,
  vehicle,
} from '@/__test__/fake-fleet';
import {
  click,
  fieldOf,
  confirm,
  follow,
  names,
  open,
  openRow,
  openPicker,
  pick,
  problems,
  type,
  valueOf,
  withWholeApp,
} from '@/__test__/whole-app';
import { formatDate } from '@/lib/format';

let api: FakeFleet;
beforeEach(() => {
  api = new FakeFleet();
  api.depots = [depot(1), depot(2)];
  api.drivers = [driver(1), driver(2)];
});
withWholeApp(() => api.fetch as typeof fetch);

const VEHICLE = `/vehicles/${uuid(201)}`;
const PATCH = `PATCH ${VEHICLE}`;
const person = (n: number): VehicleDriver => ({
  id: uuid(100 + n),
  name: `Driver ${n}`,
  photoUrl: null,
  phoneNumber: `555-010${n}`,
});
const onTheRoad = (by: VehicleDriver | null = person(1)): Partial<VehicleDetails> => ({
  trip: { ...trip({ stage: 'onTheRoad', dueAt: at(10, 5) }), driver: by },
  openTrips: 1,
});
const scheduled = (departsAt: string, by: VehicleDriver | null = null): Partial<VehicleDetails> => ({
  trip: { ...trip({ departsAt }), driver: by },
  openTrips: 1,
});
const details = () => within(screen.getByRole('complementary', { name: 'Vehicle details' }));
const factOf = (name: string) =>
  details().getByText(name, { selector: 'dt' }).nextElementSibling?.textContent;
const scan = (name = 'insurance.pdf') => new File(['x'], name, { type: 'application/pdf' });
const chooseScan = async (name: string, file: File) =>
  fireEvent.change(await screen.findByLabelText(`Photo of ${name}`), { target: { files: [file] } });
const picked = (field: string) => fieldOf(field).textContent;

async function fillIn() {
  await type('Plate number', 'TA 11-2045');
  await pick('Type', 'Truck');
  await type('Model', 'Isuzu FVR');
  await type('Capacity (tonnes)', '3.5');
  await pick('Depot', 'Depot 2');
  await waitFor(() => expect(valueOf('Vehicle ID')).toBe('TRK-1001'));
}

it('asks for the tab, the type, the depot and the search', async () => {
  api.vehicles = [
    vehicle(1),
    vehicle(2, { type: 'coveredVan', status: 'active', depot: { id: uuid(2), name: 'Depot 2' } }),
    vehicle(3, { status: 'offline' }),
  ];
  const app = await open('/vehicles');
  await waitFor(() => expect(names()).toHaveLength(3));
  await click(/^Available Now/);
  await waitFor(() => expect(names()).toEqual(['TRK-1001']));
  expect(app.search()).toEqual({ show: 'available' });
  await click(/^All/);
  await pick('Type', 'Covered Van');
  await waitFor(() => expect(names()).toEqual(['TRK-1002']));
  await pick('Depot', 'Depot 2');
  await waitFor(() =>
    expect(api.lastAsked('/vehicles')).toBe(
      `/vehicles?type=coveredVan&depotId=${uuid(2)}&page=1&limit=10`,
    ),
  );
  await type('Search vehicle, plate or driver', 'nothing');
  await screen.findByText('No vehicles match.');
  expect(app.search()).toEqual({ type: 'coveredVan', depotId: [uuid(2)], q: 'nothing' });
  await click('Clear Filters');
  await waitFor(() => expect(names()).toHaveLength(3));
  expect(app.href()).toBe('/vehicles');
});

it('filters by several depots, where all of them is no filter', async () => {
  api.depots = [depot(1), depot(2), depot(3)];
  // The last one is from before the fleet records.
  api.vehicles = [
    ...[1, 2, 3].map((n) => vehicle(n, { depot: depot(n) })),
    vehicle(4, { depot: null }),
  ];
  const choose = (name: string) => fireEvent.click(screen.getByRole('option', { name }));
  const ticked = () =>
    screen.queryAllByRole('option', { checked: true }).map((each) => each.textContent);
  // An address from before there could be several.
  const app = await open(`/vehicles?depotId=${uuid(2)}`);
  await waitFor(() => expect(names()).toEqual(['TRK-1002']));
  await waitFor(() => expect(picked('Depot')).toBe('Depot 2'));
  await pick('Depot', 'Depot 1');
  await waitFor(() => expect(names()).toEqual(['TRK-1001', 'TRK-1002']));
  expect(picked('Depot')).toBe('2 Depots');
  expect(fieldOf('Depot').title).toBe('Depot 1, Depot 2');

  choose('Depot 3');
  await waitFor(() => expect(names()).toHaveLength(4));
  expect(picked('Depot')).toBe('All Depots');
  expect(ticked()).toEqual(['All Depots', 'Depot 1', 'Depot 2', 'Depot 3']);
  expect(app.href()).toBe('/vehicles');
  choose('Depot 1');
  await waitFor(() => expect(names()).toEqual(['TRK-1002', 'TRK-1003']));
  expect(ticked()).toEqual(['Depot 2', 'Depot 3']);
  choose('Depot 1');
  choose('All Depots');
  expect(ticked()).toEqual(['All Depots']);

  for (const n of [1, 2, 3]) choose(`Depot ${n}`);
  expect(ticked()).toHaveLength(4);
  fireEvent.click(fieldOf('Depot'));
  await waitFor(() => expect(screen.queryByRole('option')).toBeNull());
  await openPicker('Depot');
  await screen.findByRole('option', { name: 'Depot 1' });
  expect(ticked()).toEqual(['All Depots']);
});

it('keeps the search in the address after Edit, and drops it for a new vehicle', async () => {
  api.vehicles = [vehicle(2), vehicle(3)];
  const app = await open('/vehicles?q=TRK-1002');
  await waitFor(() => expect(names()).toEqual(['TRK-1002']));
  expect(valueOf('Search vehicle, plate or driver')).toBe('TRK-1002');
  await openRow('Open TRK-1002');
  await follow('Edit Vehicle');
  await type('Model', 'Isuzu FVR');
  await click('Save');
  await waitFor(() => expect(app.path()).toBe('/vehicles'));
  expect(app.search()).toEqual({ q: 'TRK-1002', vehicle: uuid(202) });

  await follow('Add Vehicle');
  await fillIn();
  await click('Add Vehicle');
  await screen.findByText('TRK-1001 added');
  await waitFor(() => expect(app.search()).toEqual({ vehicle: uuid(250) }));
  await waitFor(() => expect(names()).toHaveLength(3));
});

it('opens the details only for the vehicle that the person picks', async () => {
  api.vehicles = [vehicle(1), vehicle(2)];
  const app = await open('/vehicles');
  await waitFor(() => expect(names()).toHaveLength(2));
  expect(screen.queryByRole('complementary')).toBeNull();
  expect(app.href()).toBe('/vehicles');
  await openRow('Open TRK-1002');
  await waitFor(() => expect(details().getByText('TRK-1002')).toBeTruthy());
  expect(app.search()).toEqual({ vehicle: uuid(202) });
  await click('Close details');
  await waitFor(() => expect(screen.queryByRole('complementary')).toBeNull());
  expect(app.href()).toBe('/vehicles');
});

it('shows a vehicle from before the fleet records as not added', async () => {
  const empty = { plate: null, type: null, model: null, capacityTonnes: null, depot: null };
  const service = { odometerKm: null, nextServiceKm: null, tracker: null, lastPosition: null };
  api.vehicles = [vehicle(1, { ...empty, ...service, status: 'notConnected' })];
  await open(`/vehicles?vehicle=${uuid(201)}`);
  await waitFor(() => expect(factOf('Distance today')).toBe('12 km'));
  expect(factOf('Capacity')).toBe('Not added');
  expect(factOf('Depot')).toBe('Not added');
  expect(factOf('Next service')).toBe('Not set');
  expect(factOf('Location')).toBe('No location yet');
  expect(factOf('Tracker')).toBe('None');
  const link = details().getByRole('link', { name: 'Set Up Tracker' });
  expect(link.getAttribute('href')).toBe(`/trackers/new?vehicle=${uuid(201)}`);
});

it('shows a dispatcher a vehicle with the end of the tracker number, and no changes', async () => {
  api.role = 'dispatcher';
  api.vehicles = [
    vehicle(1, {
      ...onTheRoad(),
      usualDriver: person(2),
      tracker: { id: uuid(301), lastSignalAt: new Date().toISOString(), numberEnd: '0418' },
      papers: [paper('insurance', { hasFile: true })],
    }),
  ];
  await open(`/vehicles?vehicle=${uuid(201)}`);
  await waitFor(() => expect(factOf('Usual driver')).toBe('Driver 2'));
  expect(factOf('Tracker')).toBe('•••• 0418');
  expect(details().getByRole('link', { name: 'Call Driver 1' })).toBeTruthy();
  expect(screen.queryByRole('link', { name: /Add Vehicle|Edit Vehicle|Set Up/ })).toBeNull();
  expect(details().getByRole('link', { name: 'New Trip' })).toBeTruthy();
  expect(screen.queryByRole('button', { name: 'Send to Maintenance' })).toBeNull();
  expect(screen.queryByText(/You can only change/)).toBeNull();
  fireEvent.click(details().getByRole('button', { name: 'Papers' }));
  await details().findByRole('link', { name: 'View Insurance' });
});

describe('a manager with a depot of their own', () => {
  beforeEach(() => {
    api.role = 'manager';
    api.ownDepots = [depot(2)];
  });

  it('changes only the vehicles there', async () => {
    api.vehicles = [vehicle(1), vehicle(2, { depot: depot(2) })];
    await open(`/vehicles?vehicle=${uuid(201)}`);
    await screen.findByText('You can only change vehicles in Depot 2.');
    expect(screen.queryByRole('link', { name: /Edit Vehicle|New Trip/ })).toBeNull();
    await openRow('Open TRK-1002');
    await waitFor(() => expect(details().getByText('Edit Vehicle')).toBeTruthy());
    expect(screen.queryByText(/You can only change/)).toBeNull();
    await follow('Edit Vehicle');
    await openPicker('Driver');
    await waitFor(() => expect(api.lastAsked('/drivers')).toContain(`depotId=${uuid(2)}`));
  });

  it('adds a vehicle to that depot', async () => {
    await open('/vehicles/new');
    await waitFor(() => expect(picked('Depot')).toContain('Depot 2'));
    expect(screen.getByRole('combobox', { name: 'Depot' }).hasAttribute('disabled')).toBe(true);
    expect(screen.getByText('Your depot')).toBeTruthy();
    await type('Plate number', 'TA 11-2045');
    await pick('Type', 'Truck');
    await type('Model', 'Isuzu FVR');
    await type('Capacity (tonnes)', '3.5');
    await waitFor(() => expect(valueOf('Vehicle ID')).toBe('TRK-1001'));
    await click('Add Vehicle');
    await screen.findByText('TRK-1001 added');
    expect(api.sent('POST /vehicles')).toMatchObject({ depotId: uuid(2) });
  });

  it('chooses the depot of a new vehicle when there are several', async () => {
    api.ownDepots = [depot(1), depot(2)];
    await open('/vehicles/new');
    await waitFor(() => expect(picked('Depot')).toContain('Choose Depot'));
    await pick('Depot', 'Depot 2');
    expect(picked('Depot')).toContain('Depot 2');
  });

  it('gets no form for a vehicle elsewhere, or without a depot', async () => {
    api.vehicles = [vehicle(1, { depot: null })];
    await open(`${VEHICLE}/edit`);
    await screen.findByText('You can only change vehicles in Depot 2.');
    expect(screen.queryByRole('textbox')).toBeNull();
  });
});

it('shows papers, service and drivers', async () => {
  const papers = [
    paper('registration', { hasFile: true }),
    paper('fitness', { status: 'missing', expiresOn: null }),
    paper('insurance', { status: 'expired', expiresOn: inDays(-1) }),
  ];
  api.vehicles = [vehicle(1, { papers })];
  api.maintenance = [
    { id: 'm', reason: 'Brake repair', expectedBackOn: '2026-12-31', from: '2026-12-28T06:00:00Z', until: null },
  ];
  api.vehicleDrivers = [
    driven(1, { driver: person(2), drivingNow: true }),
    driven(2, { driver: person(1), startedAt: at(13) }),
  ];
  await open(`/vehicles?vehicle=${uuid(201)}`);
  await waitFor(() => details().getByRole('button', { name: 'Papers' }));
  fireEvent.click(details().getByRole('button', { name: 'Papers' }));
  const view = await details().findByRole('link', { name: 'View Registration' });
  expect(view.getAttribute('href')).toBe(`/api/v1${VEHICLE}/papers/registration/file`);
  expect(details().getByText('In date')).toBeTruthy();
  expect(details().getByText('Not added')).toBeTruthy();
  expect(details().getByText('Expired 1 day ago')).toBeTruthy();
  fireEvent.click(details().getByRole('button', { name: 'Service' }));
  await details().findByText('Brake repair');
  fireEvent.click(details().getByRole('button', { name: 'Drivers' }));
  await details().findByText('Driving Now');
  expect(details().getByText(person(2).name)).toBeTruthy();
  expect(details().getAllByText('North Depot to Port Depot')).toHaveLength(2);
  expect(details().getByText('Today, 1:00 PM')).toBeTruthy();
});

it('says where each vehicle is going, or when its next trip leaves', async () => {
  const now = new Date();
  const later = at(9, 30, 40);
  api.vehicles = [
    vehicle(1, onTheRoad()),
    vehicle(2, scheduled(at(13))),
    vehicle(3, scheduled(at(7, 0, 1))),
    vehicle(4, scheduled(later)),
    vehicle(5),
  ];
  await open('/vehicles');
  await waitFor(() => expect(names()).toHaveLength(5));
  const rows = within(screen.getByRole('table')).getAllByRole('row');
  const date = formatDate(new Date(later), now);
  expect(rows.map((row) => row.children[6].textContent)).toEqual([
    'Trip',
    'To Port Depot',
    'Today, 1:00 PM',
    'Tomorrow, 7:00 AM',
    `${date}, 9:30 AM`,
    'No trips',
  ]);
  // The cards of a phone.
  for (const text of [
    'To Port Depot, Driver 1',
    'Next trip today, 1:00 PM',
    'Next trip tomorrow, 7:00 AM',
    `Next trip ${date}, 9:30 AM`,
  ]) {
    expect(screen.getByText(text)).toBeTruthy();
  }
  expect(screen.getAllByRole('link', { name: /^Call/ })).toHaveLength(1);
});

it('shows the trip, and calls its driver only on the road', async () => {
  api.vehicles = [vehicle(1, onTheRoad()), vehicle(2, scheduled(at(13), person(2))), vehicle(3, scheduled(at(13)))];
  await open(`/vehicles?vehicle=${uuid(201)}`);
  await waitFor(() => expect(details().getByText('On the road now')).toBeTruthy());
  expect(details().getByText('North Depot to Port Depot')).toBeTruthy();
  expect(details().getByText('Driver 1, due 10:05 AM')).toBeTruthy();
  expect(details().getByRole('link', { name: 'Call Driver 1' })).toBeTruthy();
  const link = details().getByRole('link', { name: 'Open Trip' });
  expect(link.getAttribute('href')).toBe('/transit');
  await openRow('Open TRK-1002');
  await waitFor(() => expect(details().getByText('Driver 2, Today, 1:00 PM')).toBeTruthy());
  expect(details().getByText('Next trip')).toBeTruthy();
  expect(details().queryByRole('link', { name: /^Call/ })).toBeNull();
  await openRow('Open TRK-1003');
  await waitFor(() => expect(details().getByText('No driver, Today, 1:00 PM')).toBeTruthy());
});

it('offers a new trip unless the vehicle is in maintenance or offline', async () => {
  api.vehicles = [
    vehicle(1),
    vehicle(2, { status: 'offline' }),
    vehicle(3, {
      status: 'inMaintenance',
      maintenance: { reason: 'Brakes', expectedBackOn: inDays(1), since: at(8) },
    }),
  ];
  await open(`/vehicles?vehicle=${uuid(201)}`);
  await waitFor(() => expect(details().getByRole('link', { name: 'New Trip' })).toBeTruthy());
  expect(details().getByText('No trips planned')).toBeTruthy();
  for (const n of [2, 3]) {
    await openRow(`Open TRK-100${n}`);
    await waitFor(() => expect(details().getByText(`TRK-100${n}`)).toBeTruthy());
    expect(details().queryByRole('link', { name: 'New Trip' })).toBeNull();
  }
});

it('sends a vehicle to maintenance and back', async () => {
  api.vehicles = [vehicle(1, { usualDriver: person(1) })];
  await open(`/vehicles?vehicle=${uuid(201)}`);
  await click('Send to Maintenance');
  await click('Save');
  await screen.findByText('Enter the reason');
  await type('Reason', 'Brake repair');
  await type('Expected back', inDays(-1));
  await click('Save');
  await screen.findByText('Choose a date from today on');
  expect(api.changes).toEqual([]);
  await type('Expected back', inDays(0));
  await click('Save');
  await screen.findByText('TRK-1001 is in maintenance');
  expect(api.sent(`POST ${VEHICLE}/maintenance`)).toEqual({
    reason: 'Brake repair',
    expectedBackOn: inDays(0),
  });
  await waitFor(() => expect(factOf('Next service')).toBe('In workshop now'));
  expect(factOf('Usual driver')).toBe('Driver 1');
  await click('Return to Service');
  await screen.findByText('TRK-1001 is back in service');
  await screen.findByRole('button', { name: 'Send to Maintenance' });
});

it('adds a vehicle with a usual driver, papers and a scan', async () => {
  api.drivers = [driver(1, { depot: depot(2), duty: 'absent' }), driver(2)];
  const app = await open('/vehicles/new');
  await click('Add Vehicle');
  await waitFor(() => expect(problems()).toContain('6 details need fixing'));
  await fillIn();
  // Those of the chosen depot, also someone away today.
  await pick('Driver', 'Driver 1');
  expect(api.lastAsked('/drivers')).toBe(`/drivers?depotId=${uuid(2)}&limit=20`);
  await type('Insurance', inDays(6));
  await screen.findByText('Expires in 6 days');
  await chooseScan('Insurance', scan());
  await type('Odometer (km)', '41000');
  await type('Next service at (km)', '40000');
  await click('Add Vehicle');
  await screen.findByText('Must be more than the odometer');
  await type('Next service at (km)', '44000');
  await click('Add Vehicle');
  await screen.findByText('TRK-1001 added');
  expect(api.changes).toEqual([
    {
      request: 'POST /vehicles',
      body: {
        name: 'TRK-1001',
        plate: 'TA 11-2045',
        type: 'truck',
        model: 'Isuzu FVR',
        capacityTonnes: 3.5,
        depotId: uuid(2),
        usualDriverId: uuid(101),
        papers: { registration: null, fitness: null, insurance: inDays(6), routePermit: null },
        odometerKm: 41_000,
        nextServiceKm: 44_000,
        trackerId: null,
      },
    },
    { request: `PUT /vehicles/${uuid(250)}/papers/insurance/file`, body: { file: 'insurance.pdf' } },
  ]);
  await waitFor(() => expect(app.search()).toEqual({ vehicle: uuid(250) }));
});

it('suggests an ID for the type until the person writes one', async () => {
  await open('/vehicles/new');
  await pick('Type', 'Truck');
  await waitFor(() => expect(valueOf('Vehicle ID')).toBe('TRK-1001'));
  await pick('Type', 'Covered Van');
  await waitFor(() => expect(valueOf('Vehicle ID')).toBe('VAN-2001'));
  await type('Vehicle ID', 'BLUE-1');
  await pick('Type', 'Truck');
  await screen.findByDisplayValue('BLUE-1');
  await new Promise((done) => setTimeout(done, 50));
  expect(valueOf('Vehicle ID')).toBe('BLUE-1');
});

it('keeps the new vehicle when a scan fails, opens Edit and names the paper', async () => {
  api.answers[`PUT /vehicles/${uuid(250)}/papers/fitness/file`] = () =>
    failed(503, 'STORAGE_UNAVAILABLE');
  const app = await open('/vehicles/new');
  await fillIn();
  await chooseScan('Insurance', scan());
  await chooseScan('Fitness', scan('fitness.pdf'));
  await click('Add Vehicle');
  await screen.findByText(/^TRK-1001 is saved, but not the photo of: Fitness\. The file storage/);
  await waitFor(() => expect(app.path()).toBe(`/vehicles/${uuid(250)}/edit`));
  await new Promise((done) => setTimeout(done, 50));
  expect(valueOf('Vehicle ID')).toBe('TRK-1001');
  expect(api.changes.filter(({ request }) => request === 'POST /vehicles')).toHaveLength(1);
  expect(api.sent(`PUT /vehicles/${uuid(250)}/papers/insurance/file`)).toBeTruthy();
});

it('sends only the failed scan again in Edit', async () => {
  api.vehicles = [vehicle(1)];
  const file = `PUT ${VEHICLE}/papers/fitness/file`;
  api.answers[file] = () => failed(422, 'FILE_TYPE_NOT_ALLOWED');
  await open(`${VEHICLE}/edit`);
  await type('Model', 'Hino 500');
  await chooseScan('Fitness', scan('fitness.pdf'));
  await chooseScan('Insurance', scan());
  await click('Save');
  await screen.findByText(/not the photo of: Fitness/);
  api.answers = {};
  api.changes = [];
  await click('Save');
  await screen.findByText('TRK-1001 saved');
  expect(api.changes.map(({ request }) => request)).toEqual([file]);
});

it('sends only what changed, with null for what was cleared', async () => {
  api.vehicles = [vehicle(1)];
  const app = await open(`${VEHICLE}/edit`);
  await type('Odometer (km)', '');
  await type('Fitness', inDays(30));
  await pick('Device', 'No Tracker');
  expect((screen.getByLabelText('Vehicle ID') as HTMLInputElement).readOnly).toBe(true);
  await click('Save');
  await screen.findByText('TRK-1001 saved');
  expect(api.sent(PATCH)).toEqual({
    odometerKm: null,
    papers: { fitness: inDays(30) },
    trackerId: null,
  });
  await waitFor(() => expect(app.path()).toBe('/vehicles'));
});

it('changes and clears the usual driver', async () => {
  api.vehicles = [vehicle(1, { usualDriver: person(1) })];
  await open(`${VEHICLE}/edit`);
  await waitFor(() => expect(picked('Driver')).toBe('Driver 1'));
  await pick('Driver', 'Driver 2');
  await click('Save');
  await screen.findByText('TRK-1001 saved');
  expect(api.sent(PATCH)).toEqual({ usualDriverId: uuid(102) });
  await follow('Edit Vehicle');
  await pick('Driver', 'No Usual Driver');
  await click('Save');
  await waitFor(() => expect(api.sent(PATCH)).toEqual({ usualDriverId: null }));
});

it('shows refusals under their fields', async () => {
  api.vehicles = [vehicle(1)];
  api.answers[PATCH] = () => failed(409, 'VEHICLE_PLATE_TAKEN', { vehicleName: 'TRK-1009' });
  await open(`${VEHICLE}/edit`);
  await type('Plate number', 'TA 1');
  await click('Save');
  await screen.findByText('Already used by TRK-1009');
  api.answers[PATCH] = () => failed(400, 'VALIDATION_FAILED', {}, { nextServiceKm: ['too low'] });
  await click('Save');
  await screen.findByText('Must be more than the odometer');
});

it('removes a vehicle, and says when Undo cannot bring everything back', async () => {
  api.vehicles = [vehicle(1, { usualDriver: person(1), openTrips: 2 })];
  api.answers[`POST ${VEHICLE}/restore`] = () => Response.json(vehicle(1, { tracker: null }));
  const app = await open(`${VEHICLE}/edit`);
  await click('Remove Vehicle');
  await screen.findByText('2 trips in Transit will need another vehicle. Past trips are kept.');
  await confirm('Remove Vehicle');
  await screen.findByText('TRK-1001 removed');
  await waitFor(() => expect(app.href()).toBe('/vehicles'));
  await click('Undo');
  await screen.findByText('TRK-1001 is back, but without its usual driver or tracker');
});

it('asks before it discards a form with changes', async () => {
  const app = await open('/vehicles/new');
  await type('Model', 'Hino');
  await follow('Cancel');
  await screen.findByText('This new vehicle has not been added yet.');
  await confirm('Discard');
  await waitFor(() => expect(app.path()).toBe('/vehicles'));
});

vi.setConfig({ testTimeout: 10_000 });

it('lists the trips, planned and driven', async () => {
  api.vehicles = [vehicle(1)];
  api.trips = [
    listed(1, { driver: null, departsAt: at(7, 0, 1) }),
    listed(2, { driver: person(1), stage: 'onTheRoad', startedAt: at(8, 5), distanceKm: 44.4 }),
    listed(3, { driver: person(1), stage: 'ended', startedAt: at(6, 10, -1), endedAt: at(7, 25, -1) }),
  ];
  await open(`/vehicles?vehicle=${uuid(201)}`);
  fireEvent.click(await waitFor(() => details().getByRole('button', { name: 'Trips' })));
  await details().findByText('Tomorrow, 7:00 AM');
  expect(details().getByText('No driver')).toBeTruthy();
  expect(details().getByText('Started 8:05 AM')).toBeTruthy();
  expect(details().getByText('44 km')).toBeTruthy();
  expect(details().getByText('Yesterday, 6:10 AM to 7:25 AM')).toBeTruthy();
  expect(details().getAllByText('North Depot to Port Depot')).toHaveLength(3);
});
