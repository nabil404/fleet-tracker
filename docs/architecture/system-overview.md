# System overview

This page describes the system as built today. The diagram also shows parts that are not built yet:

- **Planned for the demo**, tagged "Planned": simulated vehicles, shipments, alerts by email, and the customer tracking link.
- **Later**, with a dashed outline: vehicle trackers, partner providers and the driver app.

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
| Worker | `src/main-worker.ts` | The `telemetry`, `catchup` and `file-cleanup` queues, and their timers | Waits for Redis to return |

## Login and companies

People join by invitation, sign in, and see only their own company. The rules are in [Roles and company separation](../specs/004-rbac-tenancy.md), and the reasons in [ADR-003](adrs/ADR-003-login-and-company-separation.md).

A request passes three checks:

1. `SessionGuard` runs on every REST route and refuses a request without a session. A public route says so with `@AllowAnonymous()`.
2. `CompanyGuard` reads the company from the session and checks that the person is still a member, and not suspended. The request never names the company.
3. `withCompany()` sets the company for one database transaction. Row-level security then hides every other company's rows, even when a query forgets to filter.

| Route | Work |
| --- | --- |
| `/api/v1/auth/*` | Better Auth: sign-in, sign-out, password reset and two-step sign-in |
| `/api/v1/me` | The person, their company, their role, and their depots if they may not change every one. They change their own name, phone number and photo here |
| `/api/v1/me/password`, `/api/v1/me/security` | Changes the password, and says when it last changed and whether two-step sign-in is on |
| `/api/v1/me/devices` | Where the person is signed in. Signs out one device, or all others |
| `POST /api/v1/session/activity` | Keeps an idle session open, and notes when the device was last active |
| `GET /api/v1/invitations/:token` | What an invitation offers |
| `POST /api/v1/invitations/:token/accept` | Joins the company, and creates the account if needed |
| `/api/v1/users` | For fleet admins: members and open invitations as one list. Invites, changes, suspends and removes them, and transfers the ownership |

The API sends mail through `SMTP_URL`. In development, Mailpit catches it.

## Vehicles, drivers and files

The routes are in the [OpenAPI description](../contracts/openapi.json). Who may use them is in [Roles and company separation](../specs/004-rbac-tenancy.md).

- **Assignments:** a driver keeps a vehicle and shift, day or night, until someone changes it. The history comes from the same rows.
- **Status:** worked out in SQL when it is read, from the maintenance, the tracker's last signal and the newest position. The first rule that fits wins:

  | Status | When |
  | --- | --- |
  | `inMaintenance` | The vehicle is in the workshop |
  | `notConnected` | It has no tracker, or the tracker has sent nothing yet |
  | `offline` | The tracker has sent nothing for 15 minutes, or is marked as faulty |
  | `active` | Its newest position is moving, and no older than 15 minutes |
  | `idle` | The engine is on. If the tracker does not report the engine, the vehicle moved in the last 30 minutes |
  | `parked` | Anything else |

- **Expiry:** a paper or license is expiring from 30 days before its date. `BUSINESS_TIME_ZONE` decides when a day starts.
- **Removing** a vehicle or driver keeps the row, frees who and what was on it, and can be undone.
- **Removing a depot** is refused while vehicles or drivers belong to it or a person is set to it, and can be undone. A removed vehicle or driver cannot be restored while its depot is removed.

Photos and scans go through the API to a storage service with an S3 API. The reasons are in [ADR-004](adrs/ADR-004-s3-api-for-files.md).

1. The API checks the content of the file, not its name. It draws images again as WebP, which removes the place a photo was taken. A PDF is allowed for papers only, and stays as it is.
2. It adds a row to `files`, stores the file, then points the driver or paper to it.
3. A download checks the session, company and role each time, then streams the file.
4. Every hour the worker deletes files older than an hour that nothing points to.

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
- The gateway takes the company from the session. It closes a connection with code 4401 when there is no session, and 4403 when the person is in no company. The page then asks the API who is signed in. It leaves for the sign-in page, or reconnects when the person has a new session, as after turning two-step sign-in on.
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
| `vehicles` | A company's vehicles. `name` is the ID on screen, such as TRK-1042. A removed vehicle keeps its row, with `removed_at`. |
| `vehicle_papers` | When each paper of a vehicle expires, and its scan |
| `vehicle_maintenance` | Each time in the workshop. The vehicle is there now when `ended_at` is empty. |
| `drivers` | People who drive, with their license and photo. A removed driver keeps the row, with `removed_at`. |
| `driver_assignments` | Who drove which vehicle on which shift, and when. Neither a driver nor a vehicle's shift can have overlapping assignments. |
| `depots` | Where vehicles and drivers belong, with an address and a location. A removed depot keeps its row, with `removed_at`. |
| `files` | The type and size of each stored file. The file itself is in the storage. |
| `trackers` | Devices, each with the `unique_id` that Traccar knows, its `kind` (phone, vehicle tracker or simulator), its phone number and its last signal. A removed tracker keeps its row, with `removed_at`. |
| `tracker_assignments` | Which vehicle a tracker was on, and when. Neither a tracker nor a vehicle can have overlapping assignments. |
| `telemetry` | Every report, with its `source`. The location is empty when the device had no GPS fix. Unique by tracker, time, and whether it has a location. |
| `vehicle_latest_positions` | One row for each vehicle, pointing to its newest position |

Each of these tables has a `company_id` and a row-level security policy that compares it with the company `withCompany()` set. With no company set, they return nothing, and a company that is not a UUID is an error. The policies are forced, so they apply to `app_owner` too.

The worker starts from a tracker, not a company. Four database functions, `app_registered_tracker`, `app_tracker_assignment`, `app_active_tracker_ids` and `app_tracker_companies`, answer only which company and vehicle a tracker belongs to.

The login tables have no policy, because they are read before the company is known:

| Table | Contents |
| --- | --- |
| `user`, `account`, `session`, `verification`, `two_factor` | People, password hashes, sessions, reset links and two-step secrets |
| `organization`, `member`, `invitation` | Companies, who belongs to them with which role, depots and photo, and invitations. A removed member keeps the row, with `removed_at`, and a suspended one has `suspended_at`. |
| `password_history` | The last passwords of each person, as hashes |
| `sign_in_attempts` | Wrong passwords, counted for each email |

Every ID is a `uuid`, in both groups of tables, except the counters `telemetry.id` and `password_history.id`. `trackers.unique_id`, `account.account_id` and `account.provider_id` are text, because another system can choose them.

The definitions are in `services/backend/app/src/db/schema.ts` and `auth-schema.ts`.

## Related documents

- [ADR-001: PostGIS without TimescaleDB](adrs/ADR-001-timescaledb-vs-postgis.md)
- [ADR-002: One adapter for each position source](adrs/ADR-002-source-adapters.md)
- [ADR-003: Better Auth and row-level security](adrs/ADR-003-login-and-company-separation.md)
- [ADR-004: The S3 API for files](adrs/ADR-004-s3-api-for-files.md)
- [OpenAPI description](../contracts/openapi.json), generated from the code
