# 003: Geofencing

Status: draft, not built. Planned for milestone 6.

A geofence is an area on the map. The system raises an alert when a vehicle enters or leaves it.

## Decided in the development plan

- Geofences cover depots, ports and delivery points.
- Alerts cover arrival, departure and offline vehicles.
- Alerts appear in the dashboard and go out by email.
- Milestone 6 is done when walking into a geofence with the phone creates exactly one alert.

## Requirements that follow from the current system

- Store each geofence as `geometry(Polygon, 4326)`, to match `telemetry.location`. PostGIS can then test containment with `ST_Covers`, which also counts a point on the border as inside.
- Give every geofence and alert a `company_id`. Compare a vehicle only with its own company's geofences.
- Raise an alert when the state changes between outside and inside, not for every position inside.
- A job can run twice. The same crossing must not raise a second alert.
- A late position must not raise an alert as if the crossing had just happened.

## Cooldown

GPS drift near a border can look like many crossings. Two methods can prevent repeated alerts:

- A time cooldown ignores further crossings of the same geofence by the same vehicle for a set period. It can hide a real, quick departure.
- A confirmation rule waits for several positions, or a minimum time, on the new side. It delays every alert a little.

Use the confirmation rule first, because it removes false alerts without hiding real ones. This is a recommendation and is not agreed yet.

## Decisions needed

| Decision | Value |
|---|---|
| Method to prevent repeated alerts, and its limits | Not decided |
| Worst accuracy a position can have and still count | Not decided |
| Whether circles are allowed as well as polygons | Not decided |
| How long without positions before an offline alert | Not decided |
| Who receives alert emails | Not decided |
