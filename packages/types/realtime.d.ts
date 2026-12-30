/** A vehicle's newest position, as the browser sees it. */
export type PublicVehicle = {
  vehicleId: string;
  vehicleName: string;
  /** GPS time as an ISO string in UTC. */
  fixTime: string;
  latitude: number;
  longitude: number;
  speedKmh: number;
  /** Null means the device did not send it. The same goes for ignition. */
  course: number | null;
  ignition: boolean | null;
};

/** Messages the server sends on /realtime. */
export type RealtimeMessage =
  | { type: 'snapshot'; vehicles: PublicVehicle[] }
  | { type: 'position'; vehicle: PublicVehicle };
