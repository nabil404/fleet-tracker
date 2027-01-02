import { getRouteApi } from '@tanstack/react-router';
import type { Me } from '@tracker/types/company';

const route = getRouteApi('/_app');

export const useMe = (): Me => route.useLoaderData();
