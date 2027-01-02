// @vitest-environment jsdom
import { QueryClient } from '@tanstack/react-query';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { remember } from '@/features/auth';
import { createAppRouter } from '../router';

type Visitor =
  | 'signed out'
  | 'in a company'
  | 'an admin'
  | 'a manager'
  | 'a dispatcher'
  | 'in no company'
  | 'unknown';

const ana = { name: 'Ana', email: 'ana@example.com' };
const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status });
const failed = (status: number, code: string) =>
  json(status, { error: { code, message: '', params: {} } });

function serve(visitor: Visitor) {
  vi.stubGlobal('fetch', async (url: string) => {
    if (visitor === 'unknown') return json(502, {});
    if (url.endsWith('/auth/get-session')) {
      return json(200, visitor === 'signed out' ? null : { user: ana, session: {} });
    }
    if (visitor === 'signed out') return failed(401, 'AUTH_UNAUTHENTICATED');
    if (visitor === 'in no company') return failed(403, 'NO_ACTIVE_COMPANY');
    const roles = { 'an admin': 'admin', 'a manager': 'manager', 'a dispatcher': 'dispatcher' };
    const role = visitor === 'in a company' ? 'owner' : roles[visitor];
    return json(200, { user: ana, company: { id: 'a', name: 'A' }, role, depots: null });
  });
}

/** Where a visitor ends up after opening an address. */
async function open(path: string, visitor: Visitor): Promise<string> {
  return (await load(path, visitor)).state.location.href;
}

async function load(path: string, visitor: Visitor) {
  serve(visitor);
  window.history.replaceState(null, '', path);
  const router = createAppRouter(new QueryClient());
  await router.load();
  return router;
}

beforeEach(() => {
  remember('account', ana);
  remember('resetEmail', ana.email);
  remember('lockedUntil', Date.now() + 60_000);
});
afterEach(() => {
  sessionStorage.clear();
  vi.unstubAllGlobals();
});

const guestPages = [
  '/sign-in',
  '/two-step',
  '/session-timed-out',
  '/account-locked',
  '/forgot-password',
  '/check-email',
  '/reset-password',
  '/password-updated',
];

it.each(guestPages)('sends a signed-in person from %s to the dashboard', async (path) => {
  expect(await open(path, 'in a company')).toBe('/');
});

const tabs = [
  '/vehicles',
  '/drivers',
  '/trackers',
  '/depots',
  '/inbox',
  '/messages',
  '/transit',
  '/fleet-health',
  '/reports',
  '/users',
  '/ai-assistant',
  '/help',
  '/settings',
];

it.each(tabs)('opens %s only for a person in a company', async (path) => {
  expect(await open(path, 'in a company')).toBe(path);
  expect(await open(path, 'in no company')).toBe('/no-company');
  sessionStorage.clear();
  expect(await open(path, 'signed out')).toBe(`/sign-in?redirect=${encodeURIComponent(path)}`);
});

const id = crypto.randomUUID();
const depotForms = ['/depots/new', `/depots/${id}/edit`];
const fleetForms = [
  '/vehicles/new',
  `/vehicles/${id}/edit`,
  '/drivers/new',
  `/drivers/${id}/edit`,
  '/trackers/new',
  `/trackers/${id}/edit`,
  `/trackers/${id}/setup`,
];

it.each(['/reports', ...fleetForms, ...depotForms])(
  'sends a dispatcher from %s to the dashboard',
  async (path) => {
    expect(await open(path, 'a dispatcher')).toBe('/');
  },
);

it.each(['/vehicles', '/drivers', '/trackers', '/depots'])(
  'opens %s for a dispatcher',
  async (path) => {
    expect(await open(path, 'a dispatcher')).toBe(path);
  },
);

it.each(depotForms)('sends a manager from %s to the dashboard', async (path) => {
  expect(await open(path, 'a manager')).toBe('/');
});

it.each(['/reports', ...fleetForms])('opens %s for a manager', async (path) => {
  expect((await open(path, 'a manager')).split('?')[0]).toBe(path);
});

const userPages = ['/users', '/users/new', `/users/${id}/edit`];

it.each([...userPages, '/users/transfer'])('opens %s only for an admin', async (path) => {
  expect(await open(path, 'in a company')).toBe(path);
  expect(await open(path, 'a manager')).toBe('/');
  expect(await open(path, 'a dispatcher')).toBe('/');
});

it('opens the transfer of ownership only for the owner', async () => {
  for (const path of userPages) expect(await open(path, 'an admin')).toBe(path);
  expect(await open('/users/transfer', 'an admin')).toBe('/');
});

it('opens the dashboard after sign-in without a redirect', async () => {
  sessionStorage.clear();
  expect(await open('/', 'signed out')).toBe('/sign-in');
});

it.each(guestPages)('shows %s to a person who is signed out', async (path) => {
  expect(await open(path, 'signed out')).toBe(path);
});

it('shows the form when it cannot tell who is signed in', async () => {
  expect(await open('/sign-in', 'unknown')).toBe('/sign-in');
});

it('sends a signed-in person on to where they were going', async () => {
  expect(await open('/sign-in?redirect=/no-such-page', 'in a company')).toBe('/no-such-page');
  expect(await open('/sign-in?redirect=//evil.example', 'in a company')).toBe('/');
});

it('opens a reset link for a signed-in person, because it can be for another account', async () => {
  expect(await open('/reset-password?token=abc', 'in a company')).toBe('/reset-password?token=abc');
});

it('shows No Fleet to Open only to a person who is in no company', async () => {
  expect(await open('/no-company', 'in no company')).toBe('/no-company');
  expect(await open('/sign-in', 'in no company')).toBe('/no-company');
  expect(await open('/no-company', 'in a company')).toBe('/');
  expect(await open('/no-company', 'signed out')).toBe('/sign-in');
});

it.each([
  ['/sign-in?redirect=//evil.example', 'redirect'],
  ['/two-step?redirect=https://evil.example', 'redirect'],
  ['/session-timed-out?redirect=//evil.example', 'redirect'],
  ['/reset-password?token=abc&error=INVALID_TOKEN', 'token'],
])('does not pass a refused value of %s to the page', async (path, name) => {
  const { state } = await load(path, 'signed out');
  expect(state.matches.at(-1)?.search).not.toHaveProperty(name, expect.anything());
});
