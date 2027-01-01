// @vitest-environment jsdom
import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, expect, it, vi } from 'vitest';
import { depot, failed, FakeFleet, uuid } from '@/__test__/fake-fleet';
import {
  click,
  confirm,
  follow,
  names,
  open,
  openRow,
  problems,
  type,
  withWholeApp,
  valueOf,
} from '@/__test__/whole-app';
import type { DepotMap as RealDepotMap } from '../components/DepotMap';

// jsdom has no WebGL. This one shows the pins as text, and places one in Dhaka.
vi.mock('../components/DepotMap', () => ({
  DepotMap: ({ label, pins, chosen, onOpen, onPlace }: Parameters<typeof RealDepotMap>[0]) => (
    <section aria-label={label}>
      {pins.map(({ id, name, latitude, longitude }) => (
        <button key={id} type="button" onClick={() => onOpen?.(id)}>
          {`Pin ${name} ${latitude} ${longitude}${id === chosen ? ' chosen' : ''}`}
        </button>
      ))}
      {onPlace && (
        <button
          type="button"
          onClick={() => onPlace({ latitude: 23.8103001, longitude: 90.4125004 })}
        >
          Tap the map
        </button>
      )}
    </section>
  ),
}));

let api: FakeFleet;
beforeEach(() => {
  api = new FakeFleet();
});
withWholeApp(() => api.fetch as typeof fetch);

const many = (count: number) => Array.from({ length: count }, (_, i) => depot(i + 1));
const pins = () => screen.getAllByRole('button', { name: /^Pin / }).map((pin) => pin.textContent);
const SEARCH = 'Search depot or address';
const panel = () => within(screen.getByRole('complementary', { name: 'Location' }));

it('shows every depot on the map, and the details only of the one that the person picks', async () => {
  api.depots = many(2);
  const app = await open('/depots');
  await waitFor(() => expect(names()).toEqual(['Depot 1', 'Depot 2']));
  expect(screen.getByText('2 depots')).toBeTruthy();
  expect(pins()).toEqual(['Pin Depot 1 23.701 90.4', 'Pin Depot 2 23.702 90.4']);
  expect(panel().queryByRole('heading')).toBeNull();
  expect(screen.queryByRole('link', { name: 'Edit Depot' })).toBeNull();
  expect(app.href()).toBe('/depots');

  await click('Pin Depot 2 23.702 90.4');
  await waitFor(() => expect(pins()[1]).toContain('chosen'));
  expect(app.search()).toEqual({ depot: uuid(2) });
  expect(panel().getByText('2 Mill Road')).toBeTruthy();

  await openRow('Show Depot 1 on the map');
  await waitFor(() => expect(pins()[0]).toContain('chosen'));
  expect(panel().getByText('23.7010, 90.4000')).toBeTruthy();
});

it('asks for the page and the search, and puts both in the address', async () => {
  api.depots = many(25);
  const app = await open('/depots?page=2');
  await waitFor(() => expect(names()).toHaveLength(10));
  expect(api.lastAsked('/depots')).toBe('/depots?page=2&limit=10');
  await type(SEARCH, 'Depot 25 ');
  await waitFor(() => expect(names()).toEqual(['Depot 25']));
  expect(api.lastAsked('/depots')).toBe('/depots?q=Depot+25&page=1&limit=10');
  expect(app.search()).toEqual({ q: 'Depot 25' });
  // The space is still there for the next word.
  expect(valueOf(SEARCH)).toBe('Depot 25 ');
  await type(SEARCH, 'nothing');
  await screen.findByText('No depots match.');
  await click('Clear Filters');
  await waitFor(() => expect(names()).toHaveLength(10));
  expect(valueOf(SEARCH)).toBe('');
  expect(app.href()).toBe('/depots');
});

it.each([
  ['q=Depot+25', 'Depot 25'],
  // The router reads this one as a number.
  ['q=25', '25'],
])('searches for what the address says: %s', async (search, text) => {
  api.depots = many(25);
  await open(`/depots?${search}`);
  await waitFor(() => expect(names()).toEqual(['Depot 25']));
  expect(valueOf(SEARCH)).toBe(text);
});

it('ignores a search in the address that is longer than the API takes', async () => {
  api.depots = many(1);
  await open(`/depots?q=${'a'.repeat(101)}`);
  await waitFor(() => expect(names()).toEqual(['Depot 1']));
  expect(valueOf(SEARCH)).toBe('');
});

it('clears the search with the rest of the address when its tab is chosen again', async () => {
  api.depots = many(2);
  const app = await open('/depots?q=Depot+2');
  await waitFor(() => expect(names()).toEqual(['Depot 2']));
  await follow('Depots');
  await waitFor(() => expect(names()).toHaveLength(2));
  expect(valueOf(SEARCH)).toBe('');
  expect(app.href()).toBe('/depots');
});

it('keeps the search after Edit', async () => {
  api.depots = many(2);
  const app = await open('/depots?q=Depot+2');
  await waitFor(() => expect(names()).toEqual(['Depot 2']));
  await openRow('Show Depot 2 on the map');
  await follow('Edit Depot');
  await type('Address', '2 Harbor Street');
  await click('Save');
  await waitFor(() => expect(app.path()).toBe('/depots'));
  expect(app.search()).toEqual({ q: 'Depot 2', depot: uuid(2) });
  expect(valueOf(SEARCH)).toBe('Depot 2');
});

it('shows a depot from another page of the list', async () => {
  api.depots = many(12);
  await open(`/depots?depot=${uuid(12)}`);
  await waitFor(() => expect(pins()).toContain('Pin Depot 12 23.712 90.4 chosen'));
  expect(panel().getByText('12 Mill Road')).toBeTruthy();
});

it('shows a manager the depots without buttons that change them', async () => {
  api.role = 'manager';
  api.depots = many(1);
  await open(`/depots?depot=${uuid(1)}`);
  await waitFor(() => expect(panel().getByText('1 Mill Road')).toBeTruthy());
  expect(screen.getByRole('link', { name: 'Depots' })).toBeTruthy();
  expect(screen.queryByRole('link', { name: 'Add Depot' })).toBeNull();
  expect(screen.queryByRole('link', { name: 'Edit Depot' })).toBeNull();
});

it('adds a depot with a pin on the map', async () => {
  const app = await open('/depots');
  await screen.findByText(/^No depots yet\. Add/);
  await follow('Add Depot');
  await click('Add Depot');
  await waitFor(() => expect(problems()).toContain('4 details need fixing'));
  expect(problems()).toContain('Enter the depot name');
  expect(problems().filter((text) => text === 'Tap the map or enter a number')).toHaveLength(2);
  expect(api.changes).toEqual([]);

  await type('Depot name', ' North Depot ');
  await type('Address', '14 Ring Road East');
  await click('Tap the map');
  await waitFor(() => expect(problems()).toEqual([]));
  expect([valueOf('Latitude'), valueOf('Longitude')]).toEqual(['23.81030', '90.41250']);
  await click('Add Depot');
  await screen.findByText('North Depot added');
  expect(api.sent('POST /depots')).toEqual({
    name: 'North Depot',
    address: '14 Ring Road East',
    location: { latitude: 23.8103, longitude: 90.4125 },
  });
  await waitFor(() => expect(app.path()).toBe('/depots'));
  expect(app.search()).toEqual({ depot: uuid(50) });
});

it.each(['91', 'north', ''])('does not accept the latitude "%s"', async (latitude) => {
  await open('/depots/new');
  await type('Depot name', 'A');
  await type('Address', 'B');
  await type('Latitude', latitude);
  await type('Longitude', '-179.5');
  await click('Add Depot');
  await waitFor(() =>
    expect(problems()).toEqual(['1 detail needs fixing', 'Tap the map or enter a number']),
  );
  expect(screen.queryByRole('button', { name: /^Pin/ })).toBeNull();
});

it('says under the field that the name is taken', async () => {
  api.depots = many(1);
  api.answers[`PATCH /depots/${uuid(1)}`] = () => failed(409, 'DEPOT_NAME_TAKEN');
  const app = await open(`/depots/${uuid(1)}/edit`);
  await type('Depot name', 'Port Depot');
  await click('Save');
  await screen.findByText('Already in your list');
  expect(app.path()).toBe(`/depots/${uuid(1)}/edit`);
  await type('Depot name', 'Port Depot 2');
  await waitFor(() => expect(problems()).toEqual([]));
});

it('sends only what changed, and nothing when nothing did', async () => {
  api.depots = many(1);
  const app = await open(`/depots/${uuid(1)}/edit`);
  await type('Address', '2 Harbor Street');
  await click('Save');
  await screen.findByText('Depot 1 saved');
  expect(api.sent(`PATCH /depots/${uuid(1)}`)).toEqual({ address: '2 Harbor Street' });
  await waitFor(() => expect(app.path()).toBe('/depots'));

  api.changes = [];
  await follow('Edit Depot');
  await screen.findByLabelText('Address');
  await click('Save');
  await waitFor(() => expect(app.path()).toBe('/depots'));
  expect(api.changes).toEqual([]);
});

it('does not remove a depot in use, and says why', async () => {
  api.depots = [depot(1, { vehicleCount: 3, driverCount: 1 })];
  await open(`/depots/${uuid(1)}/edit`);
  await screen.findByText('Move its 3 vehicles and 1 driver to another depot first');
  const button = screen.getByRole('button', { name: 'Remove Depot' }) as HTMLButtonElement;
  expect(button.disabled).toBe(true);
});

it('says why when the depot came into use just now', async () => {
  api.depots = many(1);
  api.answers[`DELETE /depots/${uuid(1)}`] = () =>
    failed(409, 'DEPOT_IN_USE', { vehicleCount: 1, driverCount: 0, memberCount: 2 });
  await open(`/depots/${uuid(1)}/edit`);
  await click('Remove Depot');
  await confirm('Remove Depot');
  await screen.findByText('Move its 1 vehicle and 2 people to another depot first');
});

it('removes a depot, and brings it back', async () => {
  api.depots = many(2);
  const app = await open(`/depots/${uuid(1)}/edit?depot=${uuid(1)}`);
  await click('Remove Depot');
  await confirm('Remove Depot');
  await screen.findByText('Depot 1 removed');
  await waitFor(() => expect(app.href()).toBe('/depots'));
  await waitFor(() => expect(names()).toEqual(['Depot 2']));
  await click('Undo');
  await screen.findByText('Depot 1 is back');
  await waitFor(() => expect(names()).toHaveLength(2));
});

it('asks before it discards a form with changes', async () => {
  const app = await open('/depots/new');
  await click('Tap the map');
  await follow('Cancel');
  await screen.findByText('This new depot has not been added yet.');
  await confirm('Keep Editing');
  expect(app.path()).toBe('/depots/new');
  await follow('Cancel');
  await confirm('Discard');
  await waitFor(() => expect(app.path()).toBe('/depots'));
});

type Ask = Geolocation['getCurrentPosition'];
const geolocation = (getCurrentPosition: Ask) =>
  Object.defineProperty(navigator, 'geolocation', {
    configurable: true,
    value: { getCurrentPosition },
  });
const here = { coords: { latitude: 23.7512, longitude: 90.4301 } } as GeolocationPosition;

it('puts the pin where the device is', async () => {
  let answer: PositionCallback = () => {};
  geolocation((found) => void (answer = found));
  await open('/depots/new');
  await click('Use My Location');
  await screen.findByRole('button', { name: 'Finding Your Location' });
  answer(here);
  await screen.findByText('Pin set to your current location');
  expect(valueOf('Latitude')).toBe('23.75120');
  expect(problems()).toEqual([]);

  // A tap wins over an answer that comes late.
  await click('Use My Location');
  await click('Tap the map');
  answer(here);
  await screen.findByRole('button', { name: 'Use My Location' });
  expect(valueOf('Latitude')).toBe('23.81030');
});

it.each([
  [1, /does not share your location/],
  [3, 'Your location was not found. Tap the map instead.'],
])('explains when the device gives no location (code %i)', async (code, text) => {
  geolocation((_, refused) => refused?.({ code } as GeolocationPositionError));
  await open('/depots/new');
  await click('Use My Location');
  await screen.findByText(text);
});

it('says that a depot is gone', async () => {
  await open(`/depots/${uuid(9)}/edit`);
  await screen.findByText('It is no longer in your list. Someone may have removed it.');
  cleanup();
});

it('opens the details of a depot from its card on a phone', async () => {
  api.depots = many(2);
  const app = await open('/depots');
  const buttons = await screen.findAllByRole('button', { name: 'Show Depot 2 on the map' });
  expect(buttons).toHaveLength(2);
  fireEvent.click(buttons[1]);
  await waitFor(() => expect(app.search()).toEqual({ depot: uuid(2) }));
});
