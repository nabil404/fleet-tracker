import type { RealtimeMessage, PublicVehicle } from '@tracker/types/realtime';

export type Vehicles = ReadonlyMap<string, PublicVehicle>;

/** Late messages never move a vehicle back in time. */
function newer(current: PublicVehicle | undefined, incoming: PublicVehicle): PublicVehicle {
  return current && Date.parse(current.fixTime) > Date.parse(incoming.fixTime) ? current : incoming;
}

export function applyMessage(state: Vehicles, message: RealtimeMessage): Vehicles {
  if (message.type === 'snapshot') {
    return new Map(message.vehicles.map((v) => [v.vehicleId, newer(state.get(v.vehicleId), v)]));
  }
  const { vehicle } = message;
  return new Map(state).set(vehicle.vehicleId, newer(state.get(vehicle.vehicleId), vehicle));
}
