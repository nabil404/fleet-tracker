// @vitest-environment jsdom
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, expect, it, vi } from 'vitest';
import {
  depot,
  driver,
  failed,
  FakeFleet,
  inDays,
  north,
  uuid,
  vehicle,
} from '@/__test__/fake-fleet';
import {
  click,
  confirm,
  follow,
  names,
  open,
  openRow,
  openPicker,
  pick,
  problems,
  type,
  withWholeApp,
} from '@/__test__/whole-app';

let api: FakeFleet;
beforeEach(() => {
  api = new FakeFleet();
  api.depots = [depot(1), depot(2)];
  URL.createObjectURL = () => 'blob:photo';
  URL.revokeObjectURL = () => {};
});
withWholeApp(() => api.fetch as typeof fetch);

const DRIVER = `/drivers/${uuid(101)}`;
const onVehicle = (shift: 'day' | 'night' = 'day') =>
  ({
    duty: 'onDuty',
    assignment: { vehicle: { id: uuid(201), name: 'TRK-1001' }, shift },
  }) as const;
const details = () => within(screen.getByRole('complementary', { name: 'Driver details' }));
const photo = (name = 'karim.png', kind = 'image/png') => new File(['x'], name, { type: kind });
const choosePhoto = async (file: File) =>
  fireEvent.change(await screen.findByLabelText('Driver photo'), { target: { files: [file] } });

async function fillIn() {
  await type('Full name', 'Karim Uddin');
  await type('Phone', '555-0112');
  await pick('Depot', 'Depot 2');
  await pick('License type', 'Heavy');
  await type('License number', 'DL-2012');
  await type('Expiry date', inDays(6));
}

it('asks for the tab, the depot, the search and the page', async () => {
  api.drivers = [
    ...Array.from({ length: 11 }, (_, i) => driver(i + 1)),
    driver(12, onVehicle()),
    driver(13, { duty: 'absent', depot: { id: uuid(2), name: 'Depot 2' } }),
  ];
  const app = await open('/drivers');
  await waitFor(() => expect(names()).toHaveLength(10));
  await click(/^Free/);
  await waitFor(() => expect(api.lastAsked('/drivers')).toBe('/drivers?show=free&page=1&limit=10'));
  await click('Next page');
  await waitFor(() => expect(names()).toEqual(['Driver 11']));
  await click(/^Absent/);
  await waitFor(() => expect(names()).toEqual(['Driver 13']));
  expect(app.search()).toEqual({ show: 'absent' });
  await pick('Depot', 'Depot 1');
  await screen.findByText('No drivers match.');
  expect(app.search()).toEqual({ show: 'absent', depotId: [uuid(1)] });
  await click('Clear Filters');
  await type('Search name, phone or vehicle', 'Driver 12');
  await waitFor(() => expect(names()).toEqual(['Driver 12']));
  expect(app.href()).toBe('/drivers');
});

it('shows a dispatcher a driver, with a call and no changes', async () => {
  api.role = 'dispatcher';
  api.drivers = [driver(1)];
  await open(`/drivers?driver=${uuid(101)}`);
  await waitFor(() => expect(details().getByText('DL-1')).toBeTruthy());
  expect(details().getByRole('link', { name: 'Call 555-0101' })).toBeTruthy();
  expect(screen.queryByRole('link', { name: /Add Driver|Edit Driver/ })).toBeNull();
  expect(screen.queryByRole('combobox', { name: 'Duty today' })).toBeNull();
  expect(screen.queryByText(/You can only change/)).toBeNull();
});

it('lets a manager change only the drivers of their own depot', async () => {
  api.role = 'manager';
  api.ownDepots = [depot(2)];
  api.drivers = [driver(1), driver(2, { depot: depot(2) })];
  await open(`/drivers?driver=${uuid(101)}`);
  await screen.findByText('You can only change drivers in Depot 2.');
  expect(screen.queryByRole('link', { name: 'Edit Driver' })).toBeNull();
  await openRow('Open Driver 2');
  await follow('Edit Driver');
  await screen.findByText('Only a fleet admin can move it');
  const field = screen.getByRole('combobox', { name: 'Depot' });
  expect(field.hasAttribute('disabled')).toBe(true);
  await openPicker('Day vehicle');
  await waitFor(() => expect(api.lastAsked('/vehicles')).toContain(`depotId=${uuid(2)}`));
});

it('lets a manager of two depots move a driver between them', async () => {
  api.role = 'manager';
  api.depots = [depot(1), depot(2), depot(3)];
  api.ownDepots = [depot(1), depot(2)];
  api.drivers = [driver(1), driver(3, { depot: depot(3) })];
  await open(`/drivers?driver=${uuid(103)}`);
  await screen.findByText('You can only change drivers in Depot 1 or Depot 2.');
  await openRow('Open Driver 1');
  await follow('Edit Driver');
  // The list has a picker with the same name.
  await screen.findByRole('textbox', { name: 'Full name' });
  expect(screen.getByText('Only your depots are listed')).toBeTruthy();
  await openPicker('Depot');
  fireEvent.click(await screen.findByRole('option', { name: 'Depot 2' }));
  await openPicker('Depot');
  await screen.findByRole('option', { name: 'Depot 1' });
  expect(screen.queryByRole('option', { name: 'Depot 3' })).toBeNull();
  await openPicker('Day vehicle');
  await waitFor(() =>
    expect(api.lastAsked('/vehicles')).toContain(`depotId=${uuid(1)}&depotId=${uuid(2)}`),
  );
  await click('Save');
  await screen.findByText('Driver 1 saved');
  expect(api.sent(`PATCH ${DRIVER}`)).toEqual({ depotId: uuid(2) });
});

it('shows no form for a driver of another depot', async () => {
  api.role = 'manager';
  api.ownDepots = [depot(2)];
  api.drivers = [driver(1)];
  await open(`${DRIVER}/edit`);
  await screen.findByText('You can only change drivers in Depot 2.');
  expect(screen.queryByRole('textbox')).toBeNull();
  expect(screen.queryByRole('button', { name: 'Save' })).toBeNull();
});

it('opens the details only for the driver that the person picks', async () => {
  api.drivers = [driver(1), driver(2)];
  const app = await open('/drivers');
  await waitFor(() => expect(names()).toHaveLength(2));
  expect(screen.queryByRole('complementary')).toBeNull();
  expect(app.href()).toBe('/drivers');
  await openRow('Open Driver 2');
  await waitFor(() => expect(details().getByText('Driver 2')).toBeTruthy());
  expect(app.search()).toEqual({ driver: uuid(102) });
  await click('Close details');
  await waitFor(() => expect(screen.queryByRole('complementary')).toBeNull());
  expect(app.href()).toBe('/drivers');
});

it('shows a driver, with a link to call and one to the vehicle', async () => {
  api.vehicles = [vehicle(1)];
  api.drivers = [
    driver(1, {
      ...onVehicle('night'),
      license: { type: 'heavy', number: 'DL-1', expiresOn: inDays(-2), status: 'expired' },
    }),
  ];
  api.driverHistory = [
    { vehicle: { id: uuid(201), name: 'TRK-1001' }, shift: 'night', from: '2026-12-20T00:00:00Z', until: null },
  ];
  await open(`/drivers?driver=${uuid(101)}`);
  const call = await waitFor(() => details().getByRole('link', { name: 'Call 555-0101' }));
  expect(call.getAttribute('href')).toBe('tel:5550101');
  expect(details().getByText('Expired 2 days ago')).toBeTruthy();
  expect(details().getByText('TRK-1001, night')).toBeTruthy();
  expect(details().getByText('Not added')).toBeTruthy();
  const link = details().getByRole('link', { name: 'Open TRK-1001' });
  expect(link.getAttribute('href')).toBe(`/vehicles?vehicle=${uuid(201)}`);
  fireEvent.click(details().getByRole('button', { name: 'Vehicles' }));
  await details().findByText(/^Since Dec 20/);
  expect(details().getByText('Night')).toBeTruthy();
});

it('sets who is on leave, and who is back', async () => {
  api.drivers = [driver(1, onVehicle())];
  await open(`/drivers?driver=${uuid(101)}`);
  await pick('Duty today', 'On Leave');
  await screen.findByText('Driver 1 is on leave');
  expect(api.sent(`PATCH ${DRIVER}`)).toEqual({ away: 'onLeave' });
  await waitFor(() =>
    expect(screen.getByRole('combobox', { name: 'Duty today' }).textContent).toBe('On Leave'),
  );
  await pick('Duty today', 'Available');
  await screen.findByText('Driver 1 is available');
  expect(api.sent(`PATCH ${DRIVER}`)).toEqual({ away: null });
});

it('adds a driver, then the photo', async () => {
  const app = await open('/drivers/new');
  await click('Add Driver');
  await waitFor(() => expect(problems()).toContain('6 details need fixing'));
  expect(problems()).toEqual(
    expect.arrayContaining([
      'Enter the full name',
      'Enter the phone number',
      'Choose a depot',
      'Choose the license type',
      'Enter the license number',
      'Choose the expiry date',
    ]),
  );
  await fillIn();
  await screen.findByText('Expires in 6 days');
  await choosePhoto(photo());
  await click('Add Driver');
  await screen.findByText('Karim Uddin added');
  expect(api.changes).toEqual([
    {
      request: 'POST /drivers',
      body: {
        name: 'Karim Uddin',
        phoneNumber: '555-0112',
        emergencyContact: null,
        depotId: uuid(2),
        licenseType: 'heavy',
        licenseNumber: 'DL-2012',
        licenseExpiresOn: inDays(6),
        dayVehicleId: null,
      },
    },
    { request: `PUT /drivers/${uuid(150)}/photo`, body: { file: 'karim.png' } },
  ]);
  await waitFor(() => expect(app.search()).toEqual({ driver: uuid(150) }));
});

it('keeps the new driver when the photo fails, and opens Edit', async () => {
  api.answers[`PUT /drivers/${uuid(150)}/photo`] = () => failed(503, 'STORAGE_UNAVAILABLE');
  const app = await open('/drivers/new');
  await fillIn();
  await choosePhoto(photo());
  await click('Add Driver');
  await screen.findByText(/^Karim Uddin is saved, but the photo is not\. The file storage/);
  await waitFor(() => expect(app.path()).toBe(`/drivers/${uuid(150)}/edit`));
  expect(api.changes.filter(({ request }) => request === 'POST /drivers')).toHaveLength(1);
});

it('sends only the photo again after it failed in Edit', async () => {
  api.drivers = [driver(1)];
  api.answers[`PUT ${DRIVER}/photo`] = () => failed(422, 'FILE_TYPE_NOT_ALLOWED');
  const app = await open(`${DRIVER}/edit`);
  await type('Full name', 'Karim');
  await choosePhoto(photo());
  await click('Save');
  await screen.findByText(/^Karim is saved, but the photo is not/);
  expect(app.path()).toBe(`${DRIVER}/edit`);
  api.answers = {};
  api.changes = [];
  await click('Save');
  await screen.findByText('Karim saved');
  expect(api.changes).toEqual([{ request: `PUT ${DRIVER}/photo`, body: { file: 'karim.png' } }]);
});

it('refuses a photo that the API cannot read', async () => {
  await open('/drivers/new');
  await choosePhoto(photo('scan.pdf', 'application/pdf'));
  await screen.findByText('Choose a JPEG, PNG or WebP image');
  expect(screen.queryByRole('button', { name: 'Remove' })).toBeNull();
});

it('removes the photo on Save', async () => {
  api.drivers = [driver(1, { photoUrl: '/api/v1/photo' })];
  await open(`${DRIVER}/edit`);
  await click('Remove');
  expect(api.changes).toEqual([]);
  await click('Save');
  await screen.findByText('Driver 1 saved');
  expect(api.changes.map(({ request }) => request)).toEqual([`DELETE ${DRIVER}/photo`]);
});

it('sends only what changed, and gives a day vehicle', async () => {
  api.drivers = [driver(1), driver(2)];
  const taken = { id: uuid(102), name: 'Driver 2', photoUrl: null, phoneNumber: '555-0102' };
  api.vehicles = [vehicle(1), vehicle(2, { dayDriver: taken })];
  await open(`${DRIVER}/edit`);
  await openPicker('Day vehicle');
  const busy = await screen.findByRole('option', { name: 'TRK-1002 (Driver 2)' });
  expect(busy.getAttribute('aria-disabled')).toBe('true');
  fireEvent.click(screen.getByRole('option', { name: 'TRK-1001' }));
  await type('Emergency contact (optional)', '555-0212');
  await click('Save');
  await screen.findByText('Driver 1 saved');
  expect(api.sent(`PATCH ${DRIVER}`)).toEqual({
    emergencyContact: '555-0212',
    dayVehicleId: uuid(201),
  });
});

it.each([
  [{ duty: 'onLeave' } as const, 'On Leave today'],
  [onVehicle('night'), 'Drives TRK-1001 at night'],
])('locks the day vehicle and says why (%#)', async (values, why) => {
  api.drivers = [driver(1, values)];
  await open(`${DRIVER}/edit`);
  await screen.findByText(why);
  const field = screen.getByRole('combobox', { name: 'Day vehicle' }) as HTMLButtonElement;
  expect(field.disabled).toBe(true);
});

it('says under the field whose phone number it is', async () => {
  api.drivers = [driver(1)];
  api.answers[`PATCH ${DRIVER}`] = () => failed(409, 'DRIVER_PHONE_TAKEN', { driverName: 'Rahim' });
  await open(`${DRIVER}/edit`);
  await type('Phone', '555-0115');
  await click('Save');
  await screen.findByText('Already used by Rahim');
});

it('removes a driver, and says why Undo fails', async () => {
  api.drivers = [driver(1, { ...onVehicle(), depot: north })];
  api.answers[`POST ${DRIVER}/restore`] = () => failed(409, 'DEPOT_REMOVED', { depotName: 'Depot 1' });
  const app = await open(`${DRIVER}/edit`);
  await click('Remove Driver');
  await screen.findByText('TRK-1001 will have no day driver. Past trips are kept.');
  await confirm('Remove Driver');
  await screen.findByText('Driver 1 removed');
  await waitFor(() => expect(app.href()).toBe('/drivers'));
  await click('Undo');
  await screen.findByText('Its depot, Depot 1, was removed too, so it cannot come back.');
});

it('asks before it discards a form with changes', async () => {
  const app = await open('/drivers/new');
  await choosePhoto(photo());
  await follow('Cancel');
  await screen.findByText('This new driver has not been added yet.');
  await confirm('Discard');
  await waitFor(() => expect(app.path()).toBe('/drivers'));
});

vi.setConfig({ testTimeout: 10_000 });
