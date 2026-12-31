/** Names a depot in another record, such as a driver. DepotDetails has the rest. */
export type Depot = { id: string; name: string };

/** GET /api/v1/depots has a Page of these. */
export type DepotDetails = Depot & {
  address: string;
  location: { latitude: number; longitude: number };
  /** How many belong to it now. It can be removed when both are 0. */
  vehicleCount: number;
  driverCount: number;
};
