# 002: Trip detection

Status: draft, not built

A trip is one journey by a vehicle, from when it starts moving until it stops for long enough. The development plan asks for moving, idle and offline states and for route history in milestone 4. It does not mention trips or set any thresholds.

This is not the same as a planned trip. The tables `trips` and `trip_stops` hold the trips that people plan, with a driver and stops. See the [system overview](../architecture/system-overview.md#vehicles-drivers-and-files). A detected trip comes only from positions.

## Inputs available today

All of these are columns of `telemetry`:

- `recorded_at`, the GPS time, or the device's own time when there is no location
- `speed_kmh`. A missing speed is saved as 0. It is NULL when there is no location.
- `ignition`, which is NULL when the device does not send it
- `accuracy_m`, which is NULL when the device does not send it
- `location`, which is NULL when the device had no GPS fix

## Requirements that follow from the current system

- Detection must work without ignition. NULL means unknown, not off.
- Detection must use GPS time, not arrival time.
- A late position can fall inside a trip, or between two trips, that is already recorded. The result must be the same as if it had arrived in order.
- The same position can be processed twice. That must not create a second trip.
- A trip belongs to the vehicle and company on its positions, and needs its own `company_id`.
- A gap in positions is not proof of a stop. The vehicle may be in a tunnel.

## Decisions needed

| Decision | Value |
|---|---|
| Speed that counts as moving | Not decided |
| How long a vehicle must move before a trip starts | Not decided |
| How long a vehicle must be stopped before a trip ends | Not decided |
| Whether ignition off ends a trip at once | Not decided |
| How long without positions before a vehicle is offline | Not decided |
| Whether a long gap ends a trip | Not decided |
| Worst accuracy a position can have and still count | Not decided |
| How a detected trip is linked to a planned one | Not decided |

Record real drives before setting these values. A phone and a wired tracker report at different rates and with different accuracy.
