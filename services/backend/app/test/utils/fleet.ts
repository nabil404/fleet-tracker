import { randomInt } from 'node:crypto';
import type { Depot } from '@tracker/types/depots';
import type { Driver } from '@tracker/types/drivers';
import type { VehicleDetails } from '@tracker/types/vehicles';
import sharp from 'sharp';
import type { Browser } from './people';

export const UNKNOWN_ID = '00000000-0000-4000-8000-000000000000';

export const jpeg = (width = 800, height = 600) =>
  sharp({ create: { width, height, channels: 3, background: 'teal' } })
    .jpeg()
    .toBuffer();

/** A date some days from now where the company works. */
export const inDays = (days: number) =>
  new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Dhaka' }).format(
    new Date(Date.now() + days * 86_400_000),
  );

export const depotBody = (changes: object = {}) => ({
  name: 'North',
  address: '12 Dock Road, Dhaka',
  location: { latitude: 23.7512, longitude: 90.4301 },
  ...changes,
});

/** Adds records through the API, as a signed-in person. */
export class Fleet {
  constructor(
    private readonly browser: Browser,
    readonly depotId: string,
  ) {}

  static async of(browser: Browser): Promise<Fleet> {
    return new Fleet(browser, (await created<Depot>(browser, '/depots', depotBody())).id);
  }

  driverBody(changes: object = {}) {
    return {
      name: 'Karim Uddin',
      phoneNumber: `017${randomInt(10_000_000, 100_000_000)}`,
      depotId: this.depotId,
      licenseType: 'heavy',
      licenseNumber: 'DL-2012',
      licenseExpiresOn: inDays(400),
      ...changes,
    };
  }

  vehicleBody(changes: object = {}) {
    const number = randomInt(1000, 1_000_000);
    return {
      name: `TRK-${number}`,
      plate: `TA ${number}`,
      type: 'truck',
      model: 'Isuzu FVR',
      capacityTonnes: 10,
      depotId: this.depotId,
      ...changes,
    };
  }

  addDriver(changes: object = {}): Promise<Driver> {
    return created(this.browser, '/drivers', this.driverBody(changes));
  }

  addVehicle(changes: object = {}): Promise<VehicleDetails> {
    return created(this.browser, '/vehicles', this.vehicleBody(changes));
  }
}

async function created<T>(browser: Browser, path: string, body: object): Promise<T> {
  const response = await browser.post(path, body);
  if (response.status !== 201) {
    throw new Error(`${path} answered ${response.status}: ${JSON.stringify(response.body)}`);
  }
  return response.body as T;
}
