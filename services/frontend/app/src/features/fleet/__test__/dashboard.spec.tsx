// @vitest-environment jsdom
import { screen, waitFor } from '@testing-library/react';
import { beforeEach, expect, it, vi } from 'vitest';
import { depot, failed, FakeFleet } from '@/__test__/fake-fleet';
import { open, withWholeApp } from '@/__test__/whole-app';
import type { RealtimeMap as RealMap } from '../components/RealtimeMap';

// jsdom has no WebGL.
vi.mock('../components/RealtimeMap', () => ({
  RealtimeMap: ({ depots }: Parameters<typeof RealMap>[0]) => (
    <ul aria-label="Depots on the map">
      {depots.map(({ id, name }) => (
        <li key={id}>{name}</li>
      ))}
    </ul>
  ),
}));

let api: FakeFleet;
beforeEach(() => {
  api = new FakeFleet();
});
withWholeApp(() => api.fetch as typeof fetch);

const onMap = () => screen.getByRole('list', { name: 'Depots on the map' }).childElementCount;

it('shows every depot on the live map, also to a dispatcher', async () => {
  api.role = 'dispatcher';
  api.depots = Array.from({ length: 101 }, (_, i) => depot(i + 1));
  await open('/');
  await waitFor(() => expect(onMap()).toBe(101));
});

it('still shows the map when the depots do not load', async () => {
  api.answers['GET /depots'] = () => failed(403, 'ROLE_NOT_ALLOWED');
  await open('/');
  await waitFor(() => expect(api.asked).toContain('/depots?page=1&limit=100'));
  expect(onMap()).toBe(0);
});
