import auth from './locales/en/auth.json';
import common from './locales/en/common.json';
import fleet from './locales/en/fleet.json';
import layout from './locales/en/layout.json';
import trackers from './locales/en/trackers.json';

/** Each feature has a namespace of its own. `common` holds what they share. */
export const resources = { en: { common, auth, fleet, layout, trackers } } as const;

export const defaultNS = 'common';
