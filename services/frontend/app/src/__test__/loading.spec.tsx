// @vitest-environment jsdom
import { fireEvent, screen, waitFor } from '@testing-library/react';
import { beforeEach, expect, it } from 'vitest';
import { depot, failed, FakeFleet, uuid, vehicle } from './fake-fleet';
import { click, names, open, type, withWholeApp } from './whole-app';

const LIST = '/api/v1/vehicles';
const ONE = `${LIST}/${uuid(201)}`;

let api: FakeFleet;
/** Requests for this path get no answer until the test releases them. */
let held: string | undefined;
let release: () => void;
let released: Promise<void>;

beforeEach(() => {
  api = new FakeFleet();
  api.depots = [depot(1)];
  api.vehicles = [vehicle(1)];
  held = undefined;
  // Made here, because a page can show its skeleton before it sends the request.
  released = new Promise((resolve) => (release = resolve));
});
withWholeApp(() => async (url, init) => {
  const { pathname } = new URL(String(url), 'http://x');
  if (`${init?.method ?? 'GET'} ${pathname}` === held) await released;
  return api.fetch(url as string, init);
});

const loading = (name: string) => screen.findByText(`Loading ${name}`);
const headerPills = () => screen.queryAllByText('Loading');

it('shows the skeleton of a list until its rows are there', async () => {
  held = `GET ${LIST}`;
  await open('/vehicles');
  await loading('Vehicles');
  // One for the wide header and one for a phone. jsdom applies no CSS.
  expect(headerPills()).toHaveLength(2);
  expect(screen.queryByRole('searchbox')).toBeNull();
  expect(screen.queryByRole('table')).toBeNull();

  release();
  await waitFor(() => expect(names()).toEqual(['TRK-1001']));
  expect(screen.queryByText('Loading Vehicles')).toBeNull();
  expect(headerPills()).toHaveLength(0);
});

it('keeps the search box while it searches after a failure', async () => {
  api.answers[`GET /vehicles`] = () => failed(400, 'VALIDATION_FAILED');
  await open('/vehicles');
  const box = await screen.findByRole('searchbox');
  delete api.answers[`GET /vehicles`];
  held = `GET ${LIST}`;
  fireEvent.change(box, { target: { value: 'TRK' } });
  await screen.findByText('Loading…');
  expect(screen.getByRole('searchbox')).toBe(box);
  release();
  await waitFor(() => expect(names()).toEqual(['TRK-1001']));
});

it('shows the skeleton of a form, and says why there is no record', async () => {
  held = `GET ${ONE}`;
  await open(`/vehicles/${uuid(201)}/edit`);
  await loading('Details');
  expect(screen.queryByRole('button', { name: 'Save' })).toBeNull();
  api.vehicles = [];
  release();
  await screen.findByText(/no longer in your list/);
  expect(screen.queryByText('Loading Details')).toBeNull();
  expect(headerPills()).toHaveLength(0);
});

it('says that it saves, and takes no second press', async () => {
  await open(`/vehicles/${uuid(201)}/edit`);
  await type('Model', 'Hino 500');
  held = `PATCH ${ONE}`;
  await click('Save');
  const saving = await screen.findByRole('button', { name: 'Saving' });
  expect(saving.getAttribute('aria-busy')).toBe('true');
  expect((saving as HTMLButtonElement).disabled).toBe(true);
  release();
  await screen.findByText('TRK-1001 saved');
  expect(api.changes).toHaveLength(1);
});

it('gives the button back after a refusal', async () => {
  api.answers[`PATCH /vehicles/${uuid(201)}`] = () => failed(500, 'INTERNAL_ERROR');
  await open(`/vehicles/${uuid(201)}/edit`);
  await type('Model', 'Hino 500');
  await click('Save');
  await screen.findByText('Something went wrong. Try again.');
  expect((screen.getByRole('button', { name: 'Save' }) as HTMLButtonElement).disabled).toBe(false);
});
