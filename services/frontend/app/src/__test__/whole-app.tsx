import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { RouterProvider } from '@tanstack/react-router';
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { toast } from 'sonner';
import { afterEach, beforeEach, vi } from 'vitest';
import { createAppRouter } from '@/router';

class FakeSocket extends EventTarget {
  close() {}
}
class FakeResizeObserver {
  observe() {}
  unobserve() {}
  disconnect() {}
}

/** Gives jsdom what it lacks, and closes the app after each test. */
export function withWholeApp(fetch: () => typeof globalThis.fetch): void {
  beforeEach(() => {
    vi.stubGlobal('fetch', fetch());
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
  });
}

/** Opens the app at an address. */
export async function open(path: string) {
  window.history.replaceState(null, '', path);
  const queryClient = new QueryClient();
  const router = createAppRouter(queryClient);
  render(
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
  await screen.findAllByRole('heading', { level: 1 });
  return {
    path: () => router.state.location.pathname,
    search: () => router.state.location.search,
    href: () => router.state.location.href,
  };
}

export const click = async (name: string | RegExp) =>
  fireEvent.click(await screen.findByRole('button', { name }));
export const follow = async (name: string | RegExp) =>
  fireEvent.click(await screen.findByRole('link', { name }));
/** Opens a row of the table. jsdom applies no CSS, so the card for a phone is there too. */
export const openRow = async (name: string) =>
  fireEvent.click(within(await screen.findByRole('table')).getByRole('button', { name }));
export const type = async (label: string, value: string) =>
  fireEvent.change(await screen.findByLabelText(label), { target: { value } });
export const valueOf = (label: string) => (screen.getByLabelText(label) as HTMLInputElement).value;

/** Opens a SearchPicker or a SelectField. */
export const openPicker = async (field: string) =>
  fireEvent.click(await screen.findByRole('combobox', { name: field }));
/** The closed part of a SearchPicker or a SelectField. An open list has a search box of that name. */
export const fieldOf = (field: string) => screen.getAllByRole('combobox', { name: field })[0];
export const pick = async (field: string, option: string | RegExp) => {
  await openPicker(field);
  fireEvent.click(await screen.findByRole('option', { name: option }));
};

/** Presses the button in the popup that asks. */
export const confirm = async (name: string) => {
  const popup = within(await screen.findByRole('alertdialog'));
  fireEvent.click(popup.getByRole('button', { name }));
};

/** The names in the table. jsdom applies no CSS, so the phone's cards are there as well. */
export const names = () =>
  within(screen.getByRole('table'))
    .queryAllByRole('rowheader')
    .map((cell) => cell.textContent);
export const problems = () =>
  screen.queryAllByRole('alert').map((each) => each.textContent);
