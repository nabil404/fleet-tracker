# ADR-001: PostGIS without TimescaleDB

## Context

Positions are both time-series data and geographic data. The backend saves one row for each report. It reads the newest position of each vehicle now, and will read route history and geofences later.

PostGIS and TimescaleDB are both PostgreSQL extensions, so one database can use both. The question is whether to add TimescaleDB, not which one to pick.

## Decision

Use PostgreSQL 17 with PostGIS. Store `telemetry` as an ordinary table with a `geometry(Point, 4326)` column. Do not add TimescaleDB now.

## Reasons

- Geofencing needs polygon tests, which PostGIS provides and TimescaleDB does not.
- `vehicle_latest_positions` answers the live map without scanning the history.
- The index on vehicle and GPS time serves route history for one vehicle.
- The demo targets one phone and at least five simulated vehicles. That is a small table.

## Consequences

- The database has no automatic partitioning, compression or retention. `telemetry` grows until someone adds a retention rule.
- A later move to a TimescaleDB hypertable needs a new primary key. Unique constraints on a hypertable must include the time column, and `telemetry.id` alone does not. The foreign key from `vehicle_latest_positions` must change with it.

Look at this decision again when history queries become slow, or when a retention period is agreed.
