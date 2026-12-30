# System overview

This page describes the system as built today. The diagram also shows parts that are not built yet:

- **Planned for the demo**, tagged "Planned": simulated vehicles, shipments, alerts, email, the REST API with login, the customer tracking link, and row-level security.
- **Later**, with a dashed outline: vehicle trackers, partner providers, the driver app and file storage.

![System architecture, including planned parts](architecture.drawio.png)

Editable source: [architecture.drawio](architecture.drawio)

## Ingestion pipeline

```
Phone -> GPS gateway (Traccar, :5055) -> POST /telemetry (API) -> convert -> BullMQ "telemetry" queue
  -> worker: find the vehicle, save once -> Redis pub/sub realtime:<companyId>
  -> WebSocket /realtime (API) -> React + MapLibre map
```

1. The GPS gateway, which runs Traccar, receives the phone's location, stores it in its own database and forwards it to the API.
2. The API checks the shared secret and the payload, converts the report to `TrackerTelemetry` and queues it. If it cannot queue the report, it answers with an error so that Traccar sends it again.
3. The worker finds the vehicle that had the tracker at the GPS time, and saves it.
4. If the position is the vehicle's newest, the worker publishes it to Redis.
5. The API sends it to every connected browser.

The worker also runs catch-up, which asks Traccar's API for reports the backend missed. The rules are in [GPS ingestion](../specs/001-gps-ingestion.md).

## Processes

`services/backend/app` is one NestJS codebase that runs as two processes.

| Process | Entry point | Work | When Redis is down |
| --- | --- | --- | --- |
| API | `src/main-api.ts` | `POST /telemetry`, the `/realtime` WebSocket, and Bull Board at `/queues` | Fails fast, so Traccar retries |
| Worker | `src/main-worker.ts` | The `telemetry` and `catchup` queues, and the catch-up timers | Waits for Redis to return |

## WebSocket

The server sends two messages on `/realtime`. Their types are in `packages/types/realtime.d.ts`.

| Message | When | Contents |
| --- | --- | --- |
| `snapshot` | Once, after connecting | The newest position of every vehicle that has one |
| `position` | On each new position | One vehicle's newest position |

- The gateway subscribes to Redis before it reads the snapshot, so no position falls between the two.
- If Redis drops, the gateway closes every client with code 1011. The page reconnects and gets a new snapshot.
- The page waits 1 second before it reconnects, and doubles the wait after each failure, up to 30 seconds.
- The gateway closes connections with code 1008 when their origin is not in `WEB_ORIGINS`.
- There is no login yet. The gateway serves only `DEMO_COMPANY_ID`.

## Database topology

There are two PostgreSQL servers. The backend never reads Traccar's database. It uses Traccar's API.

| Server | Databases | Used by | Port on the Mac |
| --- | --- | --- | --- |
| `postgres` | `tracker`, and `tracker_test` for integration tests | API and worker | `127.0.0.1:5432` |
| `gps-gateway-db` | `traccar` | GPS gateway (Traccar) | None |

Two roles use the backend's server. `app_owner` owns the tables and runs migrations. `app_user` runs the app and owns no tables, because row-level security will depend on that.

| Table | Contents |
| --- | --- |
| `vehicles` | A company's vehicles |
| `trackers` | Devices, each with the `unique_id` that Traccar knows and its `kind`: phone, vehicle tracker or simulator |
| `tracker_assignments` | Which vehicle a tracker was on, and when. One tracker cannot have overlapping assignments. |
| `telemetry` | Every report, with its `source`. The location is empty when the device had no GPS fix. Unique by tracker, time, and whether it has a location. |
| `vehicle_latest_positions` | One row for each vehicle, pointing to its newest position |

Every table has a `company_id`. The definitions are in `services/backend/app/src/db/schema.ts`.

## Related documents

- [ADR-001: PostGIS without TimescaleDB](adrs/ADR-001-timescaledb-vs-postgis.md)
- [ADR-002: One adapter for each position source](adrs/ADR-002-source-adapters.md)
- [OpenAPI description](../contracts/openapi.yaml)
- [Telemetry payload schema](../contracts/telemetry-payload.json)
