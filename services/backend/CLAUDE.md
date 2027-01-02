# Backend

NestJS API and worker, with their PostgreSQL server and Redis. Project-wide rules and commands are in the root `CLAUDE.md`.

- `app/`: one NestJS codebase with two processes, `main-api.ts` (ingest, login, REST and WebSocket) and `main-worker.ts` (all queues and timers). Features are in `src/modules/`; the database code is in `src/db/`; code that at least two modules use is in `src/common/`.
- `app/src/**/__test__/`: unit tests (`.spec.ts`), beside the code they test.
- `app/test/integration/`: integration tests (`.int-spec.ts`), in the same folders as `src/`. Shared setup and test data are in `app/test/utils/`.
- `app-db/`: the PostgreSQL image and its setup script.
- `compose.yaml`: the `postgres` and `redis` containers, and `mailpit` and `storage` (RustFS) in the `dev` profile.

## Commands

Run these from the repository root.

```bash
# Development: builds, then runs the API and worker and restarts them when you save a file
pnpm dev:backend                    # also serves Bull Board, http://localhost:3000/queues

# Checks
pnpm --filter backend typecheck     # also covers test/
pnpm --filter backend lint
pnpm --filter backend test          # unit tests, no services needed
pnpm --filter backend test:int      # needs PostgreSQL, Redis, storage and .env

# One test file, or one test by name
pnpm --filter backend exec vitest run src/modules/sources/adapters/__test__/traccar-payload.spec.ts
pnpm --filter backend exec vitest run --config vitest.config.int.ts test/integration/modules/telemetry/telemetry-store.int-spec.ts -t "part of the name"

# After changing a route or its schema: rewrite docs/contracts/openapi.json
pnpm --filter backend openapi:generate

# Database: change src/db/schema.ts, generate, review the SQL, build, migrate
pnpm --filter backend db:generate
pnpm --filter backend build && pnpm --filter backend db:migrate

# After changing Better Auth's plugins or fields: rewrite src/db/auth-schema.ts, then db:generate
pnpm --filter backend db:auth-schema

# Makes the bucket in STORAGE_BUCKET. Runs dist/, so build first
pnpm --filter backend storage:create-bucket

# Makes a company and its owner. Runs dist/, so build first
pnpm --filter backend company:create --slug acme --name "Acme" --email owner@example.com --owner-name "Ana"
```

The scripts and integration tests load the root `.env` through `src/load-env.ts`, which fills in `${VARIABLES}`. Variables exported in the shell override `.env`, so an exported `DATABASE_URL` can send `db:seed` to the wrong database.

## Behaviour that spans several files

- **Sources:** each source has an adapter in `src/modules/sources/adapters/` that implements `TelemetrySource` and converts to `TrackerTelemetry` before the queue. Its `source` field is only a label: nothing after the queue may depend on it. `SourcesModule` binds the `TELEMETRY_SOURCE` token to `TraccarAdapter`, the only adapter so far.
- **No GPS fix:** Traccar marks the report `outdated` and repeats the old place. The adapter sets `location` to null and uses the device time. The report is saved but not published, and `vehicle_latest_positions` never points to it.
- **Refused reports:** a report from the future gets a 202 and is not queued. An error would make Traccar send it again.
- **Retries:** the API must answer with an error when it cannot queue a report, because that makes Traccar send it again. Its Redis connection therefore fails fast, while the worker's waits for Redis to return.
- **Saving once:** a report is unique by tracker, time, and whether it has a location, so any job can safely run twice. A duplicate that is still the vehicle's newest position is published again, because an earlier attempt may have saved it without publishing.
- **Last signal:** `TelemetryStore.save` first updates the tracker's newest report in `trackers`, even when it is on no vehicle. The update also checks the number, because a renewal can happen in between.
- **Late positions:** they join the history. `vehicle_latest_positions` only changes for a newer GPS time, and only the newest position is published.
- **Ownership:** the vehicle and company come from the tracker assignment that applied at the time of the report, not the current one. Database constraints prevent overlapping assignments for a tracker and for a vehicle.
- **Catch-up:** the worker asks Traccar's API for missed reports and puts them on the same queue: the last 15 minutes every minute, and the last 24 hours every hour and at startup. It needs `TRACCAR_TOKEN`.
- **API paths:** routes are served under `/api/v1` by default. `configureApp` in `src/configure-app.ts` sets this for the API and the integration tests. Traccar's `FORWARD_URL` in `services/gps-gateway/compose.yaml` names the full path of `POST /api/v1/telemetry`, so change the two together. For a breaking change, add a `@Version('2')` handler beside the old one.
- **Error bodies:** `ErrorEnvelopeFilter` gives every REST error under `/api` the shape in `@tracker/types/errors`. Read a body or a query with `parseInput(schema, input)`, which throws `ValidationFailedException` with the invalid fields. Bull Board and the WebSocket do not use it.
- **OpenAPI:** the document is generated from the controllers and their Zod schemas, in `src/openapi.ts`. Never edit `docs/contracts/openapi.json` by hand; a unit test fails when it is out of date. The API shows it at `/api/docs`, without a login, unless `NODE_ENV` is `production`. Describe fields with `.describe()`, name a schema with `.meta({ id })`, and pass schemas to `@Body({ schema })`, `@Query({ schema })`, `@ApiResponse({ standardSchema })` and `ApiErrorResponse`. No global pipe validates `schema` yet, so on its own it only documents.
- **OpenAPI of the auth routes:** Better Auth's `openAPI()` plugin describes its routes, and `withAuthRoutes` in `src/openapi.ts` adds them to `/api/docs`, with Better Auth's own errors instead of ours. They are not in `docs/contracts/openapi.json`. The plugin's own routes stay in `disabledPaths`: they are under `/api/v1`, which Vite passes from the Cloudflare tunnel.
- **Bull Board:** the API serves it at `/queues`, behind HTTP Basic (`BULL_BOARD_USERNAME` and `BULL_BOARD_PASSWORD`). Its buttons change real jobs. Add new queues to the list in `main-api.ts`, and register them in `ApiModule`.
- **Realtime connection:** the gateway subscribes before it reads the snapshot, so nothing falls between the two. If Redis drops, it closes every client so that pages reconnect and get a fresh snapshot.
- **Missing values:** store them as NULL, never as a default.
- **IDs:** every ID is a `uuid`, also in Better Auth's tables (`generateId: 'uuid'` in `auth.config.ts`). The database makes the ones that the code leaves out. `database.int-spec.ts` lists the exceptions. The list `depot_ids` is `text[]`, because Better Auth's generator cannot write a list of uuids.
- **IDs in an address:** read one with `ParseUUIDPipe` or `z.uuid()`, because PostgreSQL refuses other text, which would be a 500. `invalid-ids.int-spec.ts` tries every route in the OpenAPI document that takes an ID.
- **Companies:** a company is a Better Auth organization. Every business table has a `company_id`, a row-level security policy in `schema.ts`, and `FORCE ROW LEVEL SECURITY`, which Drizzle does not write: add it by hand in a custom migration. `company-isolation.int-spec.ts` fails for a table that lacks any of them. Read and write these tables only inside `withCompany(db, companyId, ...)`; outside it they look empty.
- **Routes:** `SessionGuard` covers every route, and `@AllowAnonymous()` opens one. A route with company data also needs `CompanyGuard`, and gets the company from `@CurrentCompany()`, never from the request.
- **Worker and companies:** a report names a tracker, not a company. `TelemetryStore` finds the company with the `app_*` database functions, then uses `withCompany`. Joining `trackers` hides one that has moved to another company.
- **Lists:** every list comes in pages, built with `src/common/pagination/`. `GET /trackers` also counts the trackers of each status, so the status is worked out in SQL (`tracker-status.ts`), not in TypeScript.
- **Roles:** `ACCESS` in `@tracker/types/access` says which roles see and change each area. `@AllowRoles(ACCESS.fleet.edit)` limits a route or controller to them, and `CompanyGuard` checks it. Without it, every role gets in. `VehiclesController` and `DepotsController` are open to everyone, so each route there that changes something needs it. `DriversController` and `TrackersController` are the other way around: each route that only reads needs `ACCESS.fleet.view`.
- **Own depots:** a manager or dispatcher can have a list of depots in `member.depot_ids`. Null is every depot, and the database refuses an empty list. They see every depot and change only those. Services take the `ActiveCompany` of the request and call `requireOwnDepot` in the transaction of the change, with the depot from there. A tracker is in the depot of its vehicle, and everyone may change one that is on no vehicle. A new link needs both sides in their own depots. A list has no foreign key: check each depot with `requireDepot` inside `changeFleet` when you set it.
- **Owner:** the `member` row with the role `owner`. The index `member_one_owner` allows one for each company. Better Auth's routes for members and invitations are closed, because they know nothing of depots, suspending or the owner's rights.
- **Users:** `modules/users/` shows members and open invitations as one kind of thing, a user. `peopleOf` joins the two in SQL. Someone who accepts keeps the invitation's id as their member id, so links to them still work. Every change calls `requireMayChange` from `user-rules.ts`, and reads the acting person again inside `changeFleet`, because their own role can change in between. A change to who the admins are returns a `notice`, which goes by email to every active admin after the commit.
- **Suspended and removed members** keep their `member` row. Use `hasAccess` from `memberships.ts` in every query that decides what someone may do. A query on `member` without it also finds people who left.
- **Fleet changes:** make every change to vehicles, drivers, trackers, depots and their links inside `changeFleet(db, companyId, ...)`. One company's changes then run one after another, so a check stays true until the end. The database constraints are only the last defence, and answer with a 500. `tracker-links.ts` holds the rules for which tracker may be on a vehicle, and `usual-pair.ts` those for its usual driver.
- **Trips:** `modules/trips/read-trips.ts` is the only code that reads them: the trip a vehicle or driver shows, who is on the road, all trips, and who drove what. `modules/vehicles/distance.ts` adds up how far a vehicle drove. It only reads: creating and changing trips comes with Transit.
- **Undo:** removing sets `removed_at` and ends the link between a vehicle and its tracker at that same moment. Restoring finds it by that time, and leaves it out if the other side was removed or used since. The usual driver and the trips stay as they are, so queries must skip a removed driver. A depot is different: it has no links to end, so removing it is refused while it is in use, and restoring a vehicle or driver is refused while its depot is removed (`refuseRemovedDepot`).
- **Vehicle names:** `vehicles.name` is the ID on screen, such as TRK-1042. It never changes. Vehicles from before the fleet records have no plate, type, model or depot.
- **Vehicle status:** worked out in SQL in `vehicle-status.ts`, for the same reason as the tracker's. The rules are in `docs/architecture/system-overview.md`.
- **Dates:** compare a date with `src/db/expiry.ts`, which uses `BUSINESS_TIME_ZONE`. The database's own `current_date` changes at midnight UTC.
- **Files:** `StorageService` is the only code that talks to the storage, through the S3 API. `FilesService.save` checks and converts an upload; `@TakesOneFile()` and `@FileBytes()` read it in a controller. Never delete a file yourself: stop referring to it, and the hourly `file-cleanup` job deletes it. A new column that refers to `files` needs a foreign key and a line in `isUnused`. Without the line, the foreign key makes the job fail. The photo of a person is `member.photo_file_id`, one for each company.
- **Tracker numbers:** `trackers.unique_id` works like a key, so never log it whole. A dispatcher gets only its last 4 digits, and their search matches only those. Add a number to Traccar before anyone sees it: Traccar remembers a number it refused. To renew one, add a new device instead of renaming the old one, because an open connection keeps the old number.
- **Sign-in:** `src/modules/auth/auth.config.ts` holds every rule. The hooks count a try before checking the password, so parallel guesses cannot pass the limit. Better Auth's sign-up, company creation, member and invitation routes are closed with `disabledPaths`; our own `/invitations` routes replace them. Its routes for the password, the profile and the list of sessions are closed too, and `/me` replaces them.
- **The signed-in person:** `modules/me/` acts only on the person of the session, and is open to every role. To ask for their password again, use `requireCurrentPassword` from `modules/auth/current-password.ts`, which counts wrong tries toward the lock. Check a new password against the old ones only after that, or an open browser could be used to test old passwords. `forgetTrustedDevices` also ends open reset links.
- **Sessions:** "Keep me signed in" lasts 30 days. Without it, `idleTimeout` is set and `POST /session/activity` moves the 30-minute expiry. For every session it also sets `updated_at`, which Settings shows as the last activity of a device. Turning two-step sign-in on or off gives the browser a new session and ends the old one. Better Auth's own refresh stays off, because it would turn an idle session into a 30-day one.
- **Mail:** `MailService.dispatch` returns at once, so an answer does not show whether an account exists. Failed mail is only logged. A script must await `finish()` before it says that mail was sent.

## Gotchas

- `pnpm dev:backend` runs every `dev:*` script in `app/package.json` at once: the compiler and the two processes, which run `dist/`. Node cannot run the TypeScript directly, because NestJS needs decorators. The watching compiler uses `nest-cli.dev.json`, which keeps `dist/`, so the processes never lose their files.
- The code uses ES modules, built with SWC. Write relative and aliased imports without an extension: `resolveFully` in `app/.swcrc` adds the `.js` that Node needs.
- SWC does not check types. `typeCheck` in both Nest CLI config files does, so keep it on.
- `pnpm --filter backend build` checks types before `nest build` deletes `dist/`, so a type error leaves the old files in place. It then runs `check:dist`, which loads the compiled `ApiModule` and `WorkerModule`, each in its own process, without starting the app. This finds circular imports that crash at startup and imports that Node cannot resolve, which the unit tests miss, because Vitest does not run the SWC output.
- Avoid circular imports between classes. Under SWC they can crash the app at startup. Use `import type` when you only need the type.
- Import with `@/` (`app/src/`) or `@test/` (`app/test/`) instead of `../../`. Use `@test/` only in tests, because `test/` is not built. SWC turns the aliases into relative paths, because Node does not read `tsconfig.json`. A new alias goes in both `tsconfig.json` and `.swcrc`.
- Migrations run as `app_owner`. The app runs as `app_user`, which owns no tables; keep it that way, because row-level security depends on it. The policies apply to `app_owner` too, so a migration that changes rows must first set `app.current_company`. To add a foreign key to a table that has rows, turn `FORCE` off and on again in the same migration, as `0012_uuid_ids.sql` does. With it on, PostgreSQL sees no rows to check and accepts wrong ones.
- Nest's body parser is off (`APP_OPTIONS` in `configure-app.ts`), because Better Auth reads the raw body. The auth module parses bodies for every other route.
- `better-auth` and `@thallesp/nestjs-better-auth` have exact versions. Read the release notes and run the auth tests before you change them.
- A field that you add to Better Auth's tables is text, even when it holds an ID. With `references: { model, field: 'id' }` it becomes a `uuid` with a foreign key, as `activeOrganizationId` in `auth.config.ts` shows. The generator fails when Better Auth does not know the model. The `files` plugin there tells it about our `files` table, which Better Auth itself never uses.
- Better Auth turns off its origin and CSRF checks when it sees a test runner. `auth.config.ts` sets both explicitly; keep that.
- Drizzle leaves the SRID out of generated geometry columns. Correct them to `geometry(Point, 4326)` by hand. It also does not know about the `btree_gist` extension and the constraints `tracker_assignments_no_overlap` (`0000_initial.sql`) and `tracker_assignments_one_per_vehicle` (`0006_tracker_links.sql`), which are written by hand. The role and depot rules of `member` and `invitation`, with `member_one_owner` and `member_owner_stays`, are by hand too (`0010_roles_and_depots.sql` and `0011_users.sql`). In code, `x` is longitude and `y` is latitude.
