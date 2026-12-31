// @vitest-environment jsdom
import { cleanup, render } from '@testing-library/react';
import { afterEach, expect, it } from 'vitest';
import '@/i18n';
import { SIGN_IN_STOPS } from '../../lib/stops';
import { RoutePanel, type RoutePanelProps } from '../RoutePanel';

afterEach(cleanup);

/** How the trucks on the wide map and on the phone's strip are placed. */
const trucks = (props: Partial<RoutePanelProps>) => {
  const { container } = render(<RoutePanel stops={SIGN_IN_STOPS} at={0} {...props} />);
  return [...container.querySelectorAll('.truck-body')].map((body) =>
    body.parentElement?.getAttribute('transform'),
  );
};

it('shows the truck at the current stop, facing along the route', () => {
  expect(trucks({ at: 0 })).toEqual(['rotate(72)', 'rotate(90) scale(0.7)']);
  cleanup();
  expect(trucks({ at: 1 })).toEqual(['rotate(-18)', 'rotate(90) scale(0.7)']);
  cleanup();
  expect(trucks({ at: 2 })).toEqual(['rotate(-18)', 'rotate(90) scale(0.7)']);
});

it('shows a status instead of the truck when there is one', () => {
  expect(trucks({ tone: 'danger' })).toEqual([]);
});
