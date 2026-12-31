# System overview

This page describes the system as built today. The diagram also shows parts that are not built yet:

- **Planned for the demo**, tagged "Planned": simulated vehicles, shipments, alerts by email, and the customer tracking link.
- **Later**, with a dashed outline: vehicle trackers, partner providers, the driver app and file storage.

![System architecture, including planned parts](architecture.drawio.png)

Editable source: [architecture.drawio](architecture.drawio)

## Ingestion pipeline

```
Phone -> GPS gateway (Traccar, :5055) -> POST /api/v1/telemetry (API) -> convert -> BullMQ "telemetry" queue
  -> worker: find the vehicle, save once -> Redis pub/sub realtime:<companyId>
  -> WebSocket /realtime (API) -> React + MapLibre map
```

1. The GPS gateway, which runs Traccar, receives the phone's location, stores it in its own database and forwards it to the API.
2. The API checks the shared secret and the payload, converts the report to `TrackerTelemetry` and queues it. If it cannot queue the report, it answers with an error so that Traccar sends it again.
3. The worker notes the tracker's last signal, finds the vehicle that had the tracker at the GPS time, and saves the report. Without a vehicle, only the last signal is kept.
4. If the position is the vehicle's newest, the worker publishes it to Redis.
5. The API sends it to every connected browser of that company.

The worker also runs catch-up, which asks Traccar's API for reports the backend missed. The rules are in [GPS ingestion](../specs/001-gps-ingestion.md).

## Processes

`services/backend/app` is one NestJS codebase that runs as two processes.

| Process | Entry point | Work | When Redis is down |
| --- | --- | --- | --- |
| API | `src/main-api.ts` | `POST /api/v1/telemetry`, login and invitations, the `/realtime` WebSocket, and Bull Board at `/queues` | Fails fast, so Traccar retries |
| Worker | `src/main-worker.ts` | The `telemetry` and `catchup` queues, and the catch-up timers | Waits for Redis to return |

## Login and companies

People join by invitation, sign in, and see only their own company. The rules are in [Roles and company separation](../specs/004-rbac-tenancy.md), and the reasons in [ADR-003](adrs/ADR-003-login-and-company-separation.md).

A request passes three checks:

1. `SessionGuard` runs on every REST route and refuses a request without a session. A public route says so with `@AllowAnonymous()`.
2. `CompanyGuard` reads the company from the session and checks that the person is still a member. The request never names the company.
3. `withCompany()` sets the company for one database transaction. Row-level security then hides every other company's rows, even when a query forgets to filter.

| Route | Work |
| --- | --- |
| `/api/v1/auth/*` | Better Auth: sign-in, sign-out, password reset, two-step sign-in, and inviting teammates |
| `GET /api/v1/me` | The person, their company and their role |
| `POST /api/v1/session/activity` | Keeps an idle session open |
| `GET /api/v1/invitations/:token` | What an invitation offers |
| `POST /api/v1/invitations/:token/accept` | Joins the company, and creates the account if needed |

The API sends mail through `SMTP_URL`. In development, Mailpit catches it.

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
- The gateway takes the company from the session. It closes a connection with code 4401 when there is no session, and 4403 when the person is in no company. The page does not reconnect after these.
- It checks every connection again each minute, so signing out, an expired session or removal from the company ends it.

## Database topology

There are two PostgreSQL servers. The backend never reads Traccar's database. It uses Traccar's API.

| Server | Databases | Used by | Port on the Mac |
| --- | --- | --- | --- |
| `postgres` | `tracker`, and `tracker_test` for integration tests | API and worker | `127.0.0.1:5432` |
| `gps-gateway-db` | `traccar` | GPS gateway (Traccar) | None |

Two roles use the backend's server. `app_owner` owns the tables and runs migrations. `app_user` runs the app and owns no tables, so row-level security always applies to it.

| Table | Contents |
| --- | --- |
| `vehicles` | A company's vehicles |
| `trackers` | Devices, each with the `unique_id` that Traccar knows, its `kind` (phone, vehicle tracker or simulator), its phone number and its last signal. A removed tracker keeps its row, with `removed_at`. |
| `tracker_assignments` | Which vehicle a tracker was on, and when. Neither a tracker nor a vehicle can have overlapping assignments. |
| `telemetry` | Every report, with its `source`. The location is empty when the device had no GPS fix. Unique by tracker, time, and whether it has a location. |
| `vehicle_latest_positions` | One row for each vehicle, pointing to its newest position |

Each of these tables has a `company_id` and a row-level security policy that compares it with the company `withCompany()` set. With no company set, they return nothing. The policies are forced, so they apply to `app_owner` too.

The worker starts from a tracker, not a company. Four database functions, `app_registered_tracker`, `app_tracker_assignment`, `app_active_tracker_ids` and `app_tracker_companies`, answer only which company and vehicle a tracker belongs to.

The login tables have no policy, because they are read before the company is known:

| Table | Contents |
| --- | --- |
| `user`, `account`, `session`, `verification`, `two_factor` | People, password hashes, sessions, reset links and two-step secrets |
| `organization`, `member`, `invitation` | Companies, who belongs to them with which role, and invitations |
| `password_history` | The last passwords of each person, as hashes |
| `sign_in_attempts` | Wrong passwords, counted for each email |

The definitions are in `services/backend/app/src/db/schema.ts` and `auth-schema.ts`.

## Related documents

- [ADR-001: PostGIS without TimescaleDB](adrs/ADR-001-timescaledb-vs-postgis.md)
- [ADR-002: One adapter for each position source](adrs/ADR-002-source-adapters.md)
- [ADR-003: Better Auth and row-level security](adrs/ADR-003-login-and-company-separation.md)
- [OpenAPI description](../contracts/openapi.json), generated from the code
