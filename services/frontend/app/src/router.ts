import { QueryClient } from '@tanstack/react-query';
import { createRouter } from '@tanstack/react-router';
import { FailedPage } from '@/features/auth';
import { routeTree } from './routes/routeTree.gen';

export const queryClient = new QueryClient();

export const createAppRouter = (queryClient: QueryClient) =>
  createRouter({
    routeTree,
    context: { queryClient },
    // TanStack Query holds the data, so a visit must always run the loader.
    defaultStaleTime: 0,
    // A page whose code is here already opens without its skeleton. A page that still loads shows
    // it soon, and no longer than needed: the page itself goes on with it until the data is there.
    defaultPendingMs: 100,
    defaultPendingMinMs: 0,
    // The tabs scroll inside <main>. A new address starts at the top, unless its link or
    // navigate() has resetScroll: false.
    scrollToTopSelectors: ['main'],
    defaultErrorComponent: FailedPage,
  });

declare module '@tanstack/react-router' {
  interface Register {
    router: ReturnType<typeof createAppRouter>;
  }
}
