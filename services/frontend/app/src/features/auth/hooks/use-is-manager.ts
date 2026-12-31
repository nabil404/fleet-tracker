import { getRouteApi } from '@tanstack/react-router';
import { managers } from '../lib/guards';

const route = getRouteApi('/_app');

/** Whether the person may change the fleet. A viewer gets no buttons that change something. */
export const useIsManager = (): boolean => managers.includes(route.useLoaderData().role);
