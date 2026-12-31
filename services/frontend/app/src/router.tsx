import type { QueryClient } from '@tanstack/react-query';
import {
  createRootRouteWithContext,
  createRoute,
  createRouter,
  lazyRouteComponent,
  Outlet,
  redirect,
} from '@tanstack/react-router';
import { getInvitation, getSession, meQuery } from './auth/auth-api';
import { AccountLockedPage } from './auth/pages/account-locked';
import { CheckEmailPage } from './auth/pages/check-email';
import { FailedPage, NotFoundPage } from './auth/pages/errors';
import { ForgotPasswordPage } from './auth/pages/forgot-password';
import { InvitePage } from './auth/pages/invite';
import { NoCompanyPage } from './auth/pages/no-company';
import { PasswordUpdatedPage } from './auth/pages/password-updated';
import { ResetPasswordPage } from './auth/pages/reset-password';
import { SessionTimedOutPage } from './auth/pages/session-timed-out';
import { SignInPage } from './auth/pages/sign-in';
import { TwoStepPage } from './auth/pages/two-step';
import { safeRedirect } from './auth/redirect';
import { recall, remember } from './auth/tab-memory';
import { AppLayout } from './layout/app-layout';
import { EmptyTab } from './layout/empty-tab';
import { ApiError } from './lib/api';

const LOCK_MIN = 15;

const root = createRootRouteWithContext<{ queryClient: QueryClient }>()({
  component: Outlet,
  notFoundComponent: NotFoundPage,
});

// The router keeps the value from the address for a key that is left out here. So a
// refused value must be replaced with undefined.
const withRedirect = (search: Record<string, unknown>): { redirect?: string } => ({
  redirect: safeRedirect(search.redirect),
});

/**
 * Sends a signed-in person on to the dashboard, or to where they were going. If the API does
 * not answer, the page opens, and its form explains the problem.
 */
async function guestsOnly({
  search,
  abortController,
}: {
  search: { redirect?: string };
  abortController: AbortController;
}): Promise<void> {
  const session = await getSession(abortController.signal).catch(() => null);
  if (session) throw redirect({ href: search.redirect ?? '/' });
}

/** Everything for a signed-in person. It has no address of its own, only its tabs do. */
const appRoute = createRoute({
  getParentRoute: () => root,
  id: 'app',
  loader: async ({ context, location }) => {
    try {
      const me = await context.queryClient.ensureQueryData(meQuery);
      remember('account', { name: me.user.name, email: me.user.email });
      return me;
    } catch (error) {
      if (!(error instanceof ApiError)) throw error;
      if (error.code === 'NO_ACTIVE_COMPANY') throw redirect({ to: '/no-company' });
      if (error.status !== 401) throw error;
      const timedOut = recall('account') && recall('idleTimeout');
      throw redirect({
        to: timedOut ? '/session-timed-out' : '/sign-in',
        // The dashboard is where people go anyway.
        search: location.href === '/' ? {} : { redirect: location.href },
      });
    }
  },
  component: AppLayout,
});

const dashboardRoute = createRoute({
  getParentRoute: () => appRoute,
  path: '/',
  component: lazyRouteComponent(() => import('./dashboard/dashboard-page'), 'DashboardPage'),
});

const emptyTab = <const Path extends string>(path: Path) =>
  createRoute({ getParentRoute: () => appRoute, path, component: EmptyTab });

const signInRoute = createRoute({
  getParentRoute: () => root,
  path: '/sign-in',
  validateSearch: withRedirect,
  beforeLoad: guestsOnly,
  component: SignInPage,
});

const twoStepRoute = createRoute({
  getParentRoute: () => root,
  path: '/two-step',
  validateSearch: withRedirect,
  beforeLoad: guestsOnly,
  component: TwoStepPage,
});

const sessionTimedOutRoute = createRoute({
  getParentRoute: () => root,
  path: '/session-timed-out',
  validateSearch: withRedirect,
  beforeLoad: guestsOnly,
  loader: () => {
    const account = recall('account');
    if (!account) throw redirect({ to: '/sign-in' });
    return { account };
  },
  component: SessionTimedOutPage,
});

const accountLockedRoute = createRoute({
  getParentRoute: () => root,
  path: '/account-locked',
  beforeLoad: guestsOnly,
  loader: () => {
    const left = Math.ceil(((recall('lockedUntil') ?? 0) - Date.now()) / 60_000);
    if (left <= 0) throw redirect({ to: '/sign-in' });
    return { minutes: Math.min(left, LOCK_MIN) };
  },
  component: AccountLockedPage,
});

const inviteRoute = createRoute({
  getParentRoute: () => root,
  path: '/invite/$token',
  loader: async ({ params, abortController: { signal } }) => {
    try {
      const [invite, session] = await Promise.all([
        getInvitation(params.token, signal),
        getSession(signal).catch(() => null),
      ]);
      return { invite, signedInAs: session?.user.email };
    } catch (error) {
      if (error instanceof ApiError && error.status === 404) return { invite: null };
      throw error;
    }
  },
  component: InvitePage,
});

const forgotPasswordRoute = createRoute({
  getParentRoute: () => root,
  path: '/forgot-password',
  beforeLoad: guestsOnly,
  component: ForgotPasswordPage,
});

const checkEmailRoute = createRoute({
  getParentRoute: () => root,
  path: '/check-email',
  beforeLoad: guestsOnly,
  loader: () => {
    const email = recall('resetEmail');
    if (!email) throw redirect({ to: '/forgot-password' });
    return { email };
  },
  component: CheckEmailPage,
});

const resetPasswordRoute = createRoute({
  getParentRoute: () => root,
  path: '/reset-password',
  // Better Auth adds ?token=, or ?error= when the link is wrong or out of date.
  validateSearch: (search): { token?: string } => ({
    token: typeof search.token === 'string' && !search.error ? search.token : undefined,
  }),
  beforeLoad: async ({ search, abortController }) => {
    // A link from an email can be for another account than the one signed in here.
    if (!search.token) await guestsOnly({ search: {}, abortController });
  },
  component: ResetPasswordPage,
});

const passwordUpdatedRoute = createRoute({
  getParentRoute: () => root,
  path: '/password-updated',
  beforeLoad: guestsOnly,
  component: PasswordUpdatedPage,
});

const noCompanyRoute = createRoute({
  getParentRoute: () => root,
  path: '/no-company',
  loader: async ({ context }) => {
    try {
      await context.queryClient.ensureQueryData(meQuery);
    } catch (error) {
      if (!(error instanceof ApiError)) throw error;
      if (error.code === 'NO_ACTIVE_COMPANY') return;
      if (error.status === 401) throw redirect({ to: '/sign-in' });
      throw error;
    }
    throw redirect({ to: '/' });
  },
  component: NoCompanyPage,
});

const routeTree = root.addChildren([
  appRoute.addChildren([
    dashboardRoute,
    emptyTab('/inbox'),
    emptyTab('/messages'),
    emptyTab('/transit'),
    emptyTab('/fleet-health'),
    emptyTab('/reports'),
    emptyTab('/ai-assistant'),
    emptyTab('/help'),
    emptyTab('/settings'),
  ]),
  signInRoute,
  twoStepRoute,
  sessionTimedOutRoute,
  accountLockedRoute,
  inviteRoute,
  forgotPasswordRoute,
  checkEmailRoute,
  resetPasswordRoute,
  passwordUpdatedRoute,
  noCompanyRoute,
]);

export const createAppRouter = (queryClient: QueryClient) =>
  createRouter({
    routeTree,
    context: { queryClient },
    // TanStack Query holds the data, so a visit must always run the loader.
    defaultStaleTime: 0,
    defaultErrorComponent: FailedPage,
  });

declare module '@tanstack/react-router' {
  interface Register {
    router: ReturnType<typeof createAppRouter>;
  }
}
