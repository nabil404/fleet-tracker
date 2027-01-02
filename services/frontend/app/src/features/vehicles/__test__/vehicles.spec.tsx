// @vitest-environment jsdom
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import type { VehicleDriver } from '@tracker/types/vehicles';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  depot,
  driver,
  failed,
  FakeFleet,
  inDays,
  paper,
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
      dayDriver: person(1),
      tracker: { id: uuid(301), lastSignalAt: new Date().toISOString(), numberEnd: '0418' },
      papers: [paper('insurance', { hasFile: true })],
    }),
  ];
  await open(`/vehicles?vehicle=${uuid(201)}`);
  await waitFor(() => expect(factOf('Day driver')).toBe('Driver 1'));
  expect(factOf('Tracker')).toBe('•••• 0418');
  expect(details().getByRole('link', { name: 'Call Driver 1' })).toBeTruthy();
  expect(screen.queryByRole('link', { name: /Add Vehicle|Edit Vehicle|Set Up/ })).toBeNull();
  expect(screen.queryByRole('combobox', { name: "Today's driver" })).toBeNull();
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
    expect(screen.queryByRole('link', { name: 'Edit Vehicle' })).toBeNull();
    await openRow('Open TRK-1002');
    await openPicker("Today's driver");
    await waitFor(() => expect(api.lastAsked('/drivers')).toContain(`depotId=${uuid(2)}`));
    expect(screen.queryByText(/You can only change/)).toBeNull();
    expect(details().getByText('Edit Vehicle')).toBeTruthy();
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
  await details().findByText('No drivers yet.');
});

it('picks the driver of today, and swaps with the night driver', async () => {
  api.vehicles = [vehicle(1, { nightDriver: person(2) })];
  api.drivers = [
    driver(1),
    driver(3, { duty: 'onDuty', assignment: { vehicle: { id: 'x', name: 'TRK-9' }, shift: 'day' } }),
  ];
  await open(`/vehicles?vehicle=${uuid(201)}`);
  await pick("Today's driver", 'Driver 1');
  await screen.findByText('Driver 1 drives TRK-1001 today');
  expect(api.sent(PATCH)).toEqual({ dayDriverId: uuid(101) });
  await waitFor(() => expect(picked("Today's driver")).toBe('Driver 1'));
  await pick("Today's driver", 'Driver 2');
  await waitFor(() =>
    expect(api.sent(PATCH)).toEqual({ dayDriverId: uuid(102), nightDriverId: uuid(101) }),
  );
  await openPicker("Today's driver");
  fireEvent.change(await screen.findByPlaceholderText('Search'), { target: { value: 'Driver 3' } });
  const busy = await screen.findByRole('option', { name: 'Driver 3 (on TRK-9)' });
  expect(busy.getAttribute('aria-disabled')).toBe('true');
});

it('sends a vehicle to maintenance and back', async () => {
  api.vehicles = [vehicle(1, { dayDriver: person(1) })];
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
  expect(details().getByText('In maintenance now')).toBeTruthy();
  await click('Return to Service');
  await screen.findByText('TRK-1001 is back in service');
  await screen.findByRole('button', { name: 'Send to Maintenance' });
});

it('adds a vehicle with drivers, papers and a scan', async () => {
  const app = await open('/vehicles/new');
  await click('Add Vehicle');
  await waitFor(() => expect(problems()).toContain('6 details need fixing'));
  await fillIn();
  await pick('Day driver', 'Driver 1');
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
        dayDriverId: uuid(101),
        nightDriverId: null,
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

it('swaps the day and night drivers', async () => {
  api.vehicles = [vehicle(1, { dayDriver: person(1), nightDriver: person(2) })];
  await open(`${VEHICLE}/edit`);
  await pick('Day driver', 'Driver 2');
  await waitFor(() => expect(picked('Night driver')).toBe('Driver 1'));
  expect(picked('Day driver')).toBe('Driver 2');
  await click('Save');
  await screen.findByText('TRK-1001 saved');
  expect(api.sent(PATCH)).toEqual({ dayDriverId: uuid(102), nightDriverId: uuid(101) });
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
  api.vehicles = [vehicle(1, { dayDriver: person(1), nightDriver: person(2) })];
  api.answers[`POST ${VEHICLE}/restore`] = () => Response.json(vehicle(1, { tracker: null }));
  const app = await open(`${VEHICLE}/edit`);
  await click('Remove Vehicle');
  await screen.findByText(
    'Driver 1 and Driver 2 will have no vehicle today. Past trips are kept.',
  );
  await confirm('Remove Vehicle');
  await screen.findByText('TRK-1001 removed');
  await waitFor(() => expect(app.href()).toBe('/vehicles'));
  await click('Undo');
  await screen.findByText('TRK-1001 is back, but its driver or tracker is used elsewhere now');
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
