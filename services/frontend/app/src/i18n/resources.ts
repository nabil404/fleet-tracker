import auth from './locales/en/auth.json';
import common from './locales/en/common.json';
import depots from './locales/en/depots.json';
import drivers from './locales/en/drivers.json';
import fleet from './locales/en/fleet.json';
import layout from './locales/en/layout.json';
import settings from './locales/en/settings.json';
import trackers from './locales/en/trackers.json';
import users from './locales/en/users.json';
import vehicles from './locales/en/vehicles.json';

/** Each feature has a namespace of its own. `common` holds what they share. */
export const resources = {
  en: { common, auth, depots, drivers, fleet, layout, settings, trackers, users, vehicles },
} as const;

export const defaultNS = 'common';
