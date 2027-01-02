// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { RouterProvider } from '@tanstack/react-router';
import type { RealtimeMessage } from '@tracker/types/realtime';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { createAppRouter } from '@/router';

// jsdom has no WebGL.
vi.mock('@/features/fleet/components/RealtimeMap', () => ({ RealtimeMap: () => null }));

class FakeSocket extends EventTarget {
  static all: FakeSocket[] = [];
  constructor() {
    super();
    FakeSocket.all.push(this);
  }
  close() {}
}

class FakeResizeObserver {
  observe() {}
  unobserve() {}
  disconnect() {}
}

let signedIn: boolean;

beforeEach(() => {
  signedIn = true;
  FakeSocket.all = [];
  vi.stubGlobal('WebSocket', FakeSocket);
  vi.stubGlobal('scrollTo', () => {});
  // Tooltips need one, and jsdom has none.
  vi.stubGlobal('ResizeObserver', FakeResizeObserver);
  vi.stubGlobal('fetch', async (url: string) => {
    if (url.endsWith('/auth/get-session')) return Response.json(null);
    if (!signedIn) {
      const error = { code: 'AUTH_UNAUTHENTICATED', message: '', params: {} };
      return Response.json({ error }, { status: 401 });
    }
    return Response.json({
      user: {
          id: 'u',
          name: 'Ana Silva',
          email: 'ana@example.com',
          phoneNumber: null,
          photoUrl: null,
        },
      company: { id: 'a', name: 'Acme' },
      role: 'admin',
      depots: null,
    });
  });
});
afterEach(() => {
  cleanup();
  localStorage.clear();
  sessionStorage.clear();
  vi.unstubAllGlobals();
});

/** Opens a tab. jsdom applies no CSS, so the header has both its wide and its phone form. */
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
const titles = () => screen.getAllByRole('heading', { level: 1 }).map((h) => h.textContent);
const statuses = () => screen.getAllByRole('status').map((s) => s.textContent);
const current = () =>
  screen
    .getAllByRole('link')
    .filter((link) => link.getAttribute('aria-current') === 'page')
    .map((link) => link.getAttribute('href'));

it('names the open tab in the header, the menu and the window', async () => {
  await open('/reports');
  expect(titles()).toEqual(['Reports', 'Reports']);
  expect(current()).toEqual(['/reports']);
  await waitFor(() => expect(document.title).toBe('Reports · Acme'));
});

it('keeps one realtime connection when the tab changes', async () => {
  await open('/reports');
  fireEvent.click(screen.getByRole('link', { name: 'Inbox' }));
  await waitFor(() => expect(titles()).toEqual(['Inbox', 'Inbox']));
  expect(current()).toEqual(['/inbox']);
  expect(FakeSocket.all).toHaveLength(1);
});

it('says Live only while positions can arrive', async () => {
  await open('/');
  expect(statuses()).toEqual(['Connecting…', 'Connecting…']);
  const snapshot: RealtimeMessage = { type: 'snapshot', vehicles: [] };
  act(() => {
    FakeSocket.all[0].dispatchEvent(new MessageEvent('message', { data: JSON.stringify(snapshot) }));
  });
  expect(statuses()).toEqual(['Live Fleet Status', 'Live Fleet Status']);
  act(() => void FakeSocket.all[0].dispatchEvent(new CloseEvent('close', { code: 1006 })));
  expect(statuses()).toEqual(['Reconnecting…', 'Reconnecting…']);
});

it('has no live pill on a tab without live data', async () => {
  await open('/reports');
  expect(screen.queryByRole('status')).toBeNull();
});

it('leaves for sign-in when the session ends on a tab without the map', async () => {
  const router = await open('/reports');
  sessionStorage.clear();
  signedIn = false;
  act(() => void FakeSocket.all[0].dispatchEvent(new CloseEvent('close', { code: 4401 })));
  await waitFor(() => expect(router.state.location.pathname).toBe('/sign-in'));
  expect(router.state.location.search).toEqual({ redirect: '/reports' });
});

it('shows the names in the menu after Expand menu', async () => {
  await open('/reports');
  const menu = screen.getByRole('navigation', { name: 'Main' });
  expect(within(menu).queryByText('Fleet Health')).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: 'Expand menu' }));
  expect(within(menu).getByText('Fleet Health')).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Collapse menu' })).toBeTruthy();
});

it('keeps the menu as the person left it after a reload', async () => {
  await open('/reports');
  fireEvent.click(screen.getByRole('button', { name: 'Expand menu' }));
  cleanup();
  await open('/reports');
  fireEvent.click(screen.getByRole('button', { name: 'Collapse menu' }));
  cleanup();
  await open('/reports');
  expect(screen.getByRole('button', { name: 'Expand menu' })).toBeTruthy();
});

it('groups the tabs in the menu, and names the groups once it is open', async () => {
  await open('/reports');
  const menu = screen.getByRole('navigation', { name: 'Main' });
  const groups = () =>
    within(menu)
      .getAllByRole('group')
      .map((group) => [
        group.getAttribute('aria-label'),
        within(group)
          .getAllByRole('link')
          .map((link) => link.getAttribute('href')),
      ]);
  const expected = [
    ['Operations', ['/transit']],
    ['Fleet', ['/vehicles', '/drivers', '/trackers', '/depots', '/fleet-health']],
    ['Communication', ['/inbox', '/messages']],
    ['Insights', ['/reports', '/ai-assistant']],
  ];
  expect(groups()).toEqual(expected);
  expect(within(menu).queryByText('Communication')).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: 'Expand menu' }));
  expect(groups()).toEqual(expected);
  expect(within(menu).getByText('Communication')).toBeTruthy();
});

it('closes the phone menu once a tab is picked', async () => {
  await open('/reports');
  fireEvent.click(screen.getByRole('button', { name: 'Open menu' }));
  const menu = await screen.findByRole('dialog', { name: 'Menu' });
  fireEvent.click(within(menu).getByRole('link', { name: 'Settings' }));
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  await waitFor(() => expect(titles()).toEqual(['Settings', 'Settings']));
});

it('shows a hint for an icon in the menu, until the menu shows the names', async () => {
  await open('/reports');
  const menu = screen.getByRole('navigation', { name: 'Main' });
  fireEvent.focus(within(menu).getByRole('link', { name: 'Inbox' }));
  expect((await screen.findByRole('tooltip')).textContent).toBe('Inbox');
  fireEvent.click(screen.getByRole('button', { name: 'Expand menu' }));
  fireEvent.focus(within(menu).getByRole('link', { name: 'Inbox' }));
  expect(screen.queryByRole('tooltip')).toBeNull();
});
