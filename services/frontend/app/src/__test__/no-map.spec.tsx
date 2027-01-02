// @vitest-environment jsdom
import { screen, waitFor } from '@testing-library/react';
import { beforeEach, expect, it, vi } from 'vitest';
import { depot, FakeFleet } from './fake-fleet';
import { click, names, open, openRow, type, withWholeApp } from './whole-app';

const NO_MAP = /^This browser cannot draw the map/;

let api: FakeFleet;
beforeEach(() => {
  api = new FakeFleet();
  api.depots = [depot(1), depot(2)];
  // As in a browser that has turned its graphics off.
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
  // React reports what a boundary catches.
  vi.spyOn(console, 'error').mockImplementation(() => {});
  return () => vi.restoreAllMocks();
});
withWholeApp(() => api.fetch as typeof fetch);

it('keeps the list and the details of the depots without a map', async () => {
  await open('/depots');
  await screen.findByText(NO_MAP);
  expect(names()).toEqual(['Depot 1', 'Depot 2']);
  await openRow('Show Depot 2 on the map');
  await screen.findByRole('link', { name: 'Edit Depot' });
  expect(screen.getByText(NO_MAP)).toBeTruthy();
});

it('adds a depot without a map, from typed numbers', async () => {
  await open('/depots/new');
  await screen.findByText(NO_MAP);
  await type('Depot name', 'Harbor');
  await type('Address', '2 Harbor Street');
  await type('Latitude', '23.7');
  await type('Longitude', '90.4');
  await click('Add Depot');
  await waitFor(() => expect(api.changes).toHaveLength(1));
  expect(api.changes[0]).toEqual({
    request: 'POST /depots',
    body: {
      name: 'Harbor',
      address: '2 Harbor Street',
      location: { latitude: 23.7, longitude: 90.4 },
    },
  });
});

it('opens the dashboard without a map', async () => {
  await open('/');
  await screen.findByText(NO_MAP);
  expect(screen.queryByText('Could Not Open')).toBeNull();
});

it('does not hide another error of the map', async () => {
  vi.mocked(HTMLCanvasElement.prototype.getContext).mockImplementation(() => {
    throw new Error('Something else');
  });
  await open('/depots');
  await screen.findByText('Could Not Open');
  expect(screen.queryByText(NO_MAP)).toBeNull();
});
