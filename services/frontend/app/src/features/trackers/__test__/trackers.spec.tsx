// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { RouterProvider } from '@tanstack/react-router';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { toast } from 'sonner';
import { createAppRouter } from '@/router';
import { failed, FakeApi, tracker, truck, uuid, van } from './fake-api';

// jsdom has no WebGL.
vi.mock('@/features/fleet/components/RealtimeMap', () => ({ RealtimeMap: () => null }));

class FakeSocket extends EventTarget {
  close() {}
}
class FakeResizeObserver {
  observe() {}
  unobserve() {}
  disconnect() {}
}

let api: FakeApi;

beforeEach(() => {
  api = new FakeApi();
  vi.stubGlobal('fetch', api.fetch);
  vi.stubGlobal('WebSocket', FakeSocket);
  vi.stubGlobal('scrollTo', () => {});
  vi.stubGlobal('ResizeObserver', FakeResizeObserver);
  Element.prototype.scrollIntoView = () => {};
  Element.prototype.scrollTo = () => {};
});
afterEach(() => {
  act(() => void toast.dismiss());
  cleanup();
  sessionStorage.clear();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

async function open(path: string) {
  window.history.replaceState(null, '', path);
  const queryClient = new QueryClient();
  const router = createAppRouter(queryClient);
  render(
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
  await screen.findAllByRole('heading', { level: 1 });
  return router;
}

const button = (name: string | RegExp) => screen.getByRole('button', { name });
const click = async (name: string | RegExp) =>
  fireEvent.click(await screen.findByRole('button', { name }));
const type = (label: string, value: string) =>
  fireEvent.change(screen.getByLabelText(label), { target: { value } });
/** The numbers in the table. jsdom applies no CSS, so the phone's cards are there as well. */
const numbers = () =>
  within(screen.getByRole('table'))
    .getAllByRole('rowheader')
    .map((cell) => cell.textContent);
const details = () => within(screen.getByRole('complementary', { name: 'Tracker details' }));
const message = (text: string | RegExp) => screen.findByText(text);
const pick = async (field: string, option: string) => {
  fireEvent.click(await screen.findByRole('combobox', { name: field }));
  fireEvent.click(await screen.findByRole('option', { name: option }));
};
/** The table's row. jsdom applies no CSS, so the card for a phone is there too. */
const openRow = (number: string) =>
  fireEvent.click(
    within(screen.getByRole('table')).getByRole('button', { name: `Open tracker ${number}` }),
  );
const linkedVehicle = () => screen.getByRole('combobox', { name: 'Linked vehicle' }).textContent;
const path = (router: Awaited<ReturnType<typeof open>>) => router.state.location.pathname;
/** Reads the whole line, because parts of it are elements of their own. */
const range = (text: string) =>
  waitFor(() => {
    const pages = within(screen.getByRole('navigation', { name: 'Pages' }));
    expect(pages.getByRole('status').textContent).toBe(`Showing ${text} trackers`);
  });
const many = (count: number) => Array.from({ length: count }, (_, i) => tracker(i + 1));

it('shows a dispatcher only the end of a number, and nothing to change', async () => {
  api.role = 'dispatcher';
  api.trackers = [tracker(1, { number: undefined, vehicle: van, depotId: uuid(801) })];
  await open(`/trackers?tracker=${uuid(1)}`);
  await waitFor(() => expect(numbers()).toEqual(['•••• 0001']));
  await waitFor(() => expect(details().getByText('Van 1')).toBeTruthy());
  expect(details().getByRole('heading').textContent).toBe('•••• 0001');
  expect(screen.queryByRole('link', { name: /Add Tracker|Edit Tracker/ })).toBeNull();
  expect(screen.queryByRole('combobox')).toBeNull();
  expect(screen.queryByRole('button', { name: /Replace|Mark as/ })).toBeNull();
  expect(screen.queryByText(/You can only change/)).toBeNull();
  expect(screen.queryByRole('link', { name: 'Reports' })).toBeNull();
});

it('lets a manager change the trackers of their own depot, and those on no vehicle', async () => {
  api.role = 'manager';
  api.ownDepots = [{ id: uuid(802), name: 'Port' }];
  api.trackers = [
    tracker(1, { vehicle: van, depotId: uuid(801) }),
    tracker(2, { vehicle: truck, depotId: uuid(802) }),
    tracker(3),
  ];
  const router = await open(`/trackers?tracker=${uuid(1)}`);
  await message('You can only change trackers in Port.');
  expect(screen.queryByRole('link', { name: 'Edit Tracker' })).toBeNull();
  for (const n of [2, 3]) {
    openRow(String(4_000_000_000_000_000 + n));
    await screen.findByRole('link', { name: 'Edit Tracker' });
    expect(screen.queryByText(/You can only change/)).toBeNull();
  }
  await act(() => router.navigate({ to: '/trackers/$trackerId/edit', params: { trackerId: uuid(1) } }));
  await message('You can only change trackers in Port.');
  expect(screen.queryByRole('button', { name: 'Make New Number' })).toBeNull();
  await act(() =>
    router.navigate({
      to: '/trackers/$trackerId/setup',
      params: { trackerId: uuid(1) },
      search: { step: 'vehicle' },
    }),
  );
  await message('You can only change trackers in Port.');
  expect(screen.queryByRole('button', { name: 'Finish' })).toBeNull();
});

it('keeps the tab and the title on the pages below it', async () => {
  await open('/trackers/new');
  expect(screen.getAllByRole('heading', { level: 1 })[0].textContent).toBe('Trackers');
  const menu = within(screen.getByRole('navigation', { name: 'Main' }));
  expect(menu.getByRole('link', { name: 'Trackers' }).getAttribute('aria-current')).toBe('page');
  expect(menu.getByRole('link', { name: 'Dashboard' }).getAttribute('aria-current')).toBeNull();
});

it('asks for the page, and the tab, that the person picks', async () => {
  api.trackers = [...many(25), tracker(26, { status: 'offline' })];
  const router = await open('/trackers');
  await range('1–10 of 26');
  expect((button('Previous page') as HTMLButtonElement).disabled).toBe(true);
  fireEvent.click(button('Next page'));
  await range('11–20 of 26');
  expect(router.state.location.search).toMatchObject({ page: 2 });
  fireEvent.click(button('Page 3'));
  await range('21–26 of 26');
  expect(numbers()).toHaveLength(6);
  expect(button('Page 3').getAttribute('aria-current')).toBe('page');
  expect((button('Next page') as HTMLButtonElement).disabled).toBe(true);

  fireEvent.click(button('Offline 1'));
  await waitFor(() => expect(numbers()).toEqual(['4000000000000026']));
  expect(router.state.location.search).toMatchObject({ show: 'offline' });
  expect(router.state.location.search).not.toHaveProperty('page', expect.anything());
  // The pages stay, also when there is only one.
  const pages = within(screen.getByRole('navigation', { name: 'Pages' }));
  expect(pages.getByRole('status').textContent).toBe('Showing 1 of 1 tracker');
  expect(pages.getAllByRole('button').map((each) => (each as HTMLButtonElement).disabled)).toEqual([
    true,
    false,
    true,
  ]);
});

it('goes back to the top of a long list for a new page, but not when a tracker opens', async () => {
  api.trackers = many(25);
  const router = await open('/trackers');
  await range('1–10 of 25');
  const scrolled = vi.fn<(this: Element) => void>();
  Element.prototype.scrollTo = function (this: Element) {
    scrolled.call(this);
  };
  const list = screen.getByRole('region', { name: 'Trackers' });
  list.scrollIntoView = vi.fn();
  fireEvent.click(button('Next page'));
  await range('11–20 of 25');
  expect(list.scrollIntoView).not.toHaveBeenCalled();

  list.getBoundingClientRect = () => ({ top: -300 }) as DOMRect;
  fireEvent.click(screen.getAllByRole('button', { name: /^Open tracker/ })[4]);
  await waitFor(() => expect(router.state.location.search).toHaveProperty('tracker'));
  await waitFor(() => expect(router.state.status).toBe('idle'));
  expect(list.scrollIntoView).not.toHaveBeenCalled();
  fireEvent.click(button('Next page'));
  await range('21–25 of 25');
  expect(list.scrollIntoView).toHaveBeenCalledOnce();
  expect(scrolled).not.toHaveBeenCalled();
});

it('opens another address at the top', async () => {
  const router = await open('/trackers');
  const scrolled = vi.fn<(this: Element) => void>();
  Element.prototype.scrollTo = function (this: Element) {
    scrolled.call(this);
  };
  fireEvent.click(await screen.findByRole('link', { name: 'Add Tracker' }));
  await waitFor(() => expect(path(router)).toBe('/trackers/new'));
  await waitFor(() => expect(scrolled.mock.contexts).toContain(screen.getByRole('main')));
});

it('searches from the first page, and keeps the text out of the address', async () => {
  api.trackers = many(30);
  const router = await open('/trackers?page=2');
  await range('11–20 of 30');
  type('Search tracker number, phone number or vehicle', '555-0007');
  await waitFor(() => expect(numbers()).toEqual(['4000000000000007']));
  expect(api.lists.at(-1)).toBe('?q=555-0007&page=1&limit=10');
  expect(router.state.location.href).not.toContain('0007');
  type('Search tracker number, phone number or vehicle', 'nothing');
  await screen.findByText('No trackers match.');
  await click('Clear Filters');
  await range('1–10 of 30');
});

it('goes to the last page when the open one is gone', async () => {
  api.trackers = many(25);
  const router = await open('/trackers?page=9');
  await range('21–25 of 25');
  expect(router.state.location.search).toMatchObject({ page: 3 });
});

it('invites to add the first tracker', async () => {
  await open('/trackers');
  await screen.findByText(/^No trackers yet\./);
  expect(screen.queryByRole('button', { name: 'Clear Filters' })).toBeNull();
});

it('says why the list did not load, and tries again', async () => {
  api.trackers = many(1);
  api.answers['GET /trackers'] = () => failed(400, 'VALIDATION_FAILED');
  await open('/trackers');
  await screen.findByText('Something went wrong. Try again.');
  api.answers = {};
  await click('Try Again');
  await waitFor(() => expect(numbers()).toHaveLength(1));
});

it('links a vehicle, and takes it off again', async () => {
  api.trackers = many(1);
  await open(`/trackers?tracker=${uuid(1)}`);
  await pick('Linked vehicle', 'Van 1');
  await message('Tracker linked to Van 1');
  expect(api.changes.at(-1)).toEqual({
    request: `PUT /trackers/${uuid(1)}/vehicle`,
    body: { vehicleId: van.id },
  });
  await waitFor(() => expect(linkedVehicle()).toBe('Van 1'));
  await pick('Linked vehicle', 'Not Linked');
  await message('Tracker unlinked');
  expect(api.changes.at(-1)?.body).toEqual({ vehicleId: null });
});

it('keeps the vehicle when the picker opens and Enter is pressed', async () => {
  api.trackers = [tracker(1, { vehicle: van })];
  await open(`/trackers?tracker=${uuid(1)}`);
  fireEvent.click(await screen.findByRole('combobox', { name: 'Linked vehicle' }));
  await screen.findByRole('option', { name: 'Truck 2' });
  fireEvent.keyDown(screen.getByPlaceholderText('Search'), { key: 'Enter' });
  await waitFor(() => expect(screen.queryByRole('option')).toBeNull());
  expect(api.changes).toEqual([]);
  expect(linkedVehicle()).toBe('Van 1');
});

it('picks the first vehicle found with Enter', async () => {
  api.trackers = [tracker(1, { vehicle: van })];
  await open(`/trackers?tracker=${uuid(1)}`);
  fireEvent.click(await screen.findByRole('combobox', { name: 'Linked vehicle' }));
  await screen.findByRole('option', { name: 'Truck 2' });
  const search = screen.getByPlaceholderText('Search');
  fireEvent.change(search, { target: { value: 'truck' } });
  await waitFor(() => expect(screen.getAllByRole('option')).toHaveLength(1));
  fireEvent.keyDown(search, { key: 'Enter' });
  await message('Tracker linked to Truck 2');
});

it('says that someone else took the vehicle', async () => {
  api.trackers = many(1);
  api.answers[`PUT /trackers/${uuid(1)}/vehicle`] = () => failed(409, 'VEHICLE_HAS_TRACKER');
  await open(`/trackers?tracker=${uuid(1)}`);
  await pick('Linked vehicle', 'Van 1');
  await message('Another tracker is on this vehicle now. Choose another vehicle.');
  expect(linkedVehicle()).toBe('Not Linked');
});

it('replaces a tracker with a spare one that works', async () => {
  api.trackers = [
    tracker(1, { vehicle: van }),
    tracker(2),
    tracker(3, { status: 'faulty' }),
    tracker(4, { vehicle: truck }),
  ];
  const router = await open(`/trackers?tracker=${uuid(1)}`);
  await click('Replace Tracker');
  expect((button('Replace') as HTMLButtonElement).disabled).toBe(true);
  fireEvent.click(screen.getByRole('combobox', { name: 'New tracker for Van 1' }));
  await screen.findByRole('option', { name: /4000000000000002/ });
  expect(screen.getAllByRole('option')).toHaveLength(1);
  fireEvent.click(screen.getByRole('option'));
  await click('Replace');
  await message('Tracker replaced in Van 1');
  expect(api.changes.at(-1)?.body).toEqual({ trackerId: uuid(2) });
  expect(router.state.location.search).toMatchObject({ tracker: uuid(2) });
  expect(api.find(uuid(1))?.status).toBe('faulty');
});

it('marks a tracker as faulty and back', async () => {
  api.trackers = many(1);
  await open(`/trackers?tracker=${uuid(1)}`);
  await click('Mark as Faulty');
  await message('Tracker marked faulty');
  await click('Mark as Working');
  await message('Tracker back in use');
});

it('shows the history a page at a time', async () => {
  api.trackers = many(1);
  api.history = [
    { type: 'numberRenewed', at: '2026-05-02T12:00:00Z' },
    ...Array.from({ length: 21 }, (_, i) => ({
      type: 'vehicle' as const,
      vehicle: { id: uuid(i), name: `Old van ${i}` },
      from: `2026-04-${String(28 - i).padStart(2, '0')}T12:00:00Z`,
      until: `2026-04-${String(29 - i).padStart(2, '0')}T12:00:00Z`,
    })),
  ];
  await open(`/trackers?tracker=${uuid(1)}`);
  await click('History');
  await screen.findByText('New number');
  expect(details().queryByText('Old van 20')).toBeNull();
  await click('Show More');
  await screen.findByText('Old van 20');
  expect(screen.queryByRole('button', { name: 'Show More' })).toBeNull();
});

it('opens the details only for the tracker that the person picks', async () => {
  api.trackers = many(2);
  const router = await open('/trackers');
  await waitFor(() => expect(numbers()).toHaveLength(2));
  expect(screen.queryByRole('complementary')).toBeNull();
  expect(router.state.location.href).toBe('/trackers');
  openRow('4000000000000002');
  await waitFor(() => expect(details().getByText('4000000000000002')).toBeTruthy());
  expect(router.state.location.search).toEqual({ tracker: uuid(2) });
  await click('Close details');
  await waitFor(() => expect(screen.queryByRole('complementary')).toBeNull());
  expect(router.state.location.href).toBe('/trackers');
});

it('adds a tracker in four steps', async () => {
  const router = await open('/trackers');
  fireEvent.click(await screen.findByRole('link', { name: 'Add Tracker' }));
  await screen.findByLabelText('Phone number');
  type('Phone number', ' 555-0366 ');
  await click('Next');

  await screen.findByRole('img', { name: 'Setup code for this tracker' });
  expect(api.changes).toEqual([{ request: 'POST /trackers', body: { phoneNumber: '555-0366' } }]);
  await click('Enter by Hand');
  expect(screen.getByText('https://gps.example/')).toBeTruthy();
  await click('Next');

  await screen.findByText('Waiting for the First Signal');
  expect((button('Next') as HTMLButtonElement).disabled).toBe(true);
  api.set(uuid(1), {
    status: 'connected',
    lastSignal: {
      at: new Date().toISOString(),
      location: { latitude: 23.8103, longitude: 90.4125 },
      batteryPercent: 84,
    },
  });
  await click('Check Again');
  await screen.findByText('Signal Received');
  expect(screen.getByText('23.81030, 90.41250')).toBeTruthy();
  expect(screen.getByText('84%')).toBeTruthy();
  await click('Next');

  await pick('Vehicle', 'Truck 2');
  await click('Finish');
  await message('Tracker 0001 connected');
  await waitFor(() => expect(path(router)).toBe('/trackers'));
  expect(router.state.location.search).toEqual({ tracker: uuid(1) });
  expect(api.find(uuid(1))?.vehicle).toEqual(truck);
});

it('finds the first signal by itself', async () => {
  api.trackers = [tracker(1, { status: 'waiting', lastSignal: null })];
  await open(`/trackers/${uuid(1)}/setup?step=signal`);
  await screen.findByText('Waiting for the First Signal');
  // Faulty, because the status must not matter.
  api.set(uuid(1), { status: 'faulty', lastSignal: tracker(1).lastSignal });
  await screen.findByText('Signal Received', undefined, { timeout: 5_000 });
}, 10_000);

it('continues the setup of a tracker that waits, and can finish later again', async () => {
  api.trackers = [tracker(1, { status: 'waiting', lastSignal: null })];
  const router = await open(`/trackers?tracker=${uuid(1)}`);
  fireEvent.click(await screen.findByRole('link', { name: 'Continue Setup' }));
  await screen.findByRole('img', { name: 'Setup code for this tracker' });
  await click('Next');
  await click('Finish Later');
  await message('Tracker 0001 saved, waiting for signal');
  await waitFor(() => expect(path(router)).toBe('/trackers'));
  expect(api.changes).toEqual([]);
});

it('sets up a tracker for a vehicle, which is chosen in the last step', async () => {
  const router = await open(`/trackers/new?vehicle=${truck.id}`);
  type('Phone number', '555-0101');
  await click('Next');
  await screen.findByRole('img', { name: 'Setup code for this tracker' });
  expect(router.state.location.search).toEqual({ step: 'app', vehicle: truck.id });
  api.set(uuid(1), { status: 'connected', lastSignal: tracker(1).lastSignal });
  await click('Next');
  await click('Check Again');
  await screen.findByText('Signal Received');
  await click('Next');
  await waitFor(() =>
    expect(screen.getByRole('combobox', { name: 'Vehicle' }).textContent).toBe('Truck 2'),
  );
  await click('Finish');
  await message('Tracker 0001 connected');
  expect(api.find(uuid(1))?.vehicle).toEqual(truck);
});

it('links the vehicle also when the first signal comes later', async () => {
  api.trackers = [tracker(1, { status: 'waiting', lastSignal: null })];
  await open(`/trackers/${uuid(1)}/setup?step=signal&vehicle=${truck.id}`);
  await click('Finish Later');
  await message('Tracker 0001 saved, waiting for signal');
  expect(api.find(uuid(1))?.vehicle).toEqual(truck);
});

it('chooses no vehicle that has another tracker by now', async () => {
  api.trackers = [tracker(1), tracker(2, { vehicle: truck })];
  await open(`/trackers/${uuid(1)}/setup?step=vehicle&vehicle=${truck.id}`);
  const field = await screen.findByRole('combobox', { name: 'Vehicle' });
  expect(field.textContent).toBe('Link Later');
});

it.each([
  [{ vehicleName: 'Van 1' }, 'Already used in Van 1'],
  [{}, 'Already in your list'],
])('explains under the field that the phone number is taken (%o)', async (params, text) => {
  api.answers['POST /trackers'] = () => failed(409, 'TRACKER_PHONE_TAKEN', params);
  const router = await open('/trackers/new');
  type('Phone number', '555-0001');
  await click('Next');
  expect((await screen.findByRole('alert')).textContent).toBe(text);
  type('Phone number', '555-0002');
  await waitFor(() => expect(screen.queryByRole('alert')).toBeNull());
  expect(path(router)).toBe('/trackers/new');
});

it.each([
  ['', 'Enter the phone number'],
  ['12', 'Enter a phone number with 3 to 20 digits'],
  ['call me', 'Enter a phone number with 3 to 20 digits'],
])('does not send the phone number "%s"', async (value, text) => {
  await open('/trackers/new');
  type('Phone number', value);
  await click('Next');
  expect((await screen.findByRole('alert')).textContent).toBe(text);
  expect(api.changes).toEqual([]);
});

it('stays on the form when the GPS server does not answer', async () => {
  api.answers['POST /trackers'] = () => failed(503, 'GPS_GATEWAY_UNAVAILABLE');
  const router = await open('/trackers/new');
  type('Phone number', '555-0001');
  await click('Next');
  await message(/^The GPS server did not answer/);
  expect(path(router)).toBe('/trackers/new');
});

it('asks before it discards a form with changes', async () => {
  const router = await open('/trackers/new');
  type('Phone number', '555');
  fireEvent.click(screen.getByRole('link', { name: 'Cancel' }));
  const popup = within(await screen.findByRole('alertdialog', { name: 'Discard changes?' }));
  fireEvent.click(popup.getByRole('button', { name: 'Keep Editing' }));
  await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull());
  expect(path(router)).toBe('/trackers/new');
  expect((screen.getByLabelText('Phone number') as HTMLInputElement).value).toBe('555');

  fireEvent.click(screen.getByRole('link', { name: 'Reports', hidden: true }));
  await click('Discard');
  await waitFor(() => expect(path(router)).toBe('/reports'));
});

it('signs out from a form with changes without asking', async () => {
  const router = await open('/trackers/new');
  type('Phone number', '555');
  await click('Log Out');
  await waitFor(() => expect(path(router)).toBe('/sign-in'));
  expect(screen.queryByRole('alertdialog')).toBeNull();
});

it('leaves a form without changes at once', async () => {
  const router = await open('/trackers/new');
  fireEvent.click(screen.getByRole('link', { name: 'Cancel' }));
  await waitFor(() => expect(path(router)).toBe('/trackers'));
});

it('saves a new phone number without asking', async () => {
  api.trackers = many(1);
  const router = await open(`/trackers/${uuid(1)}/edit`);
  await screen.findByLabelText('Phone number');
  type('Phone number', '555-9999');
  await click('Save');
  await message('Tracker 0001 saved');
  await waitFor(() => expect(path(router)).toBe('/trackers'));
  expect(screen.queryByRole('alertdialog')).toBeNull();
  expect(api.find(uuid(1))?.phoneNumber).toBe('555-9999');
});

it('makes a new number, after it saved the phone number', async () => {
  api.trackers = [tracker(1, { vehicle: van })];
  const router = await open(`/trackers/${uuid(1)}/edit`);
  await screen.findByLabelText('Phone number');
  type('Phone number', '555-9999');
  await click('Make New Number');
  const popup = within(await screen.findByRole('alertdialog'));
  expect(popup.getByText(/Van 1 will not show its location/)).toBeTruthy();
  fireEvent.click(popup.getByRole('button', { name: 'Make New Number' }));
  await screen.findByRole('img', { name: 'Setup code for this tracker' });
  expect(path(router)).toBe(`/trackers/${uuid(1)}/setup`);
  expect(api.changes.map(({ request }) => request)).toEqual([
    `PATCH /trackers/${uuid(1)}`,
    `POST /trackers/${uuid(1)}/renew-number`,
  ]);
  await click('Enter by Hand');
  expect(screen.getByText('7777777777777777')).toBeTruthy();
});

it('makes a new number for a tracker that has no phone number', async () => {
  api.trackers = [tracker(1, { phoneNumber: null })];
  await open(`/trackers/${uuid(1)}/edit`);
  await click('Make New Number');
  const popup = within(await screen.findByRole('alertdialog'));
  fireEvent.click(popup.getByRole('button', { name: 'Make New Number' }));
  await screen.findByRole('img', { name: 'Setup code for this tracker' });
});

async function removeFirst() {
  await click('Remove Tracker');
  const popup = within(await screen.findByRole('alertdialog'));
  fireEvent.click(popup.getByRole('button', { name: 'Remove Tracker' }));
  await message('Tracker 0001 removed');
}

it('removes a tracker, and brings it back', async () => {
  api.trackers = [tracker(1, { vehicle: van }), tracker(2)];
  const router = await open(`/trackers/${uuid(1)}/edit?tracker=${uuid(1)}`);
  await removeFirst();
  await waitFor(() => expect(path(router)).toBe('/trackers'));
  await waitFor(() => expect(numbers()).toEqual(['4000000000000002']));
  await click('Undo');
  await message('Tracker 0001 is back');
  await waitFor(() => expect(numbers()).toHaveLength(2));
});

it('says so when the vehicle is taken after Undo', async () => {
  api.trackers = [tracker(1, { vehicle: van })];
  api.answers[`POST /trackers/${uuid(1)}/restore`] = () => Response.json(tracker(1));
  await open(`/trackers/${uuid(1)}/edit`);
  await removeFirst();
  await click('Undo');
  await message('Tracker 0001 is back, but Van 1 has another tracker now');
});

it('says that a tracker is gone', async () => {
  await open(`/trackers/${uuid(5)}/edit`);
  await screen.findByText('It is no longer in your list. Someone may have removed it.');
});

it('keeps the search after Edit', async () => {
  api.trackers = many(3);
  await open('/trackers');
  await waitFor(() => expect(numbers()).toHaveLength(3));
  type('Search tracker number, phone number or vehicle', '555-0002');
  await waitFor(() => expect(numbers()).toHaveLength(1));
  openRow('4000000000000002');
  fireEvent.click(await screen.findByRole('link', { name: 'Edit Tracker' }));
  fireEvent.click(await screen.findByRole('link', { name: 'Back to Trackers' }));
  await waitFor(() => expect(numbers()).toEqual(['4000000000000002']));
});
