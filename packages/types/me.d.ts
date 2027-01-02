import type { Page } from './pagination';

/** GET /api/v1/me/security */
export type Security = {
  /** Also set when the account is made. Null for an account without a password. */
  passwordChangedAt: string | null;
  twoStepOn: boolean;
};

/** A browser where the person is signed in. */
export type Device = {
  id: string;
  /** Such as `Chrome`. Null when the browser did not say. An iPad can say that it is a Mac. */
  browser: string | null;
  /** Such as `Windows` or `iPhone`. */
  system: string | null;
  lastActiveAt: string;
  /** The one that asks. */
  current: boolean;
};

/** GET /api/v1/me/devices */
export type DeviceList = Page<Device>;
