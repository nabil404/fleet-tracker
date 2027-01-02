# Shipment tracking

Shows vehicles on a live map from phone or GPS tracker positions.

![Demo architecture](docs/architecture/architecture.drawio.png)

Editable source: [architecture.drawio](docs/architecture/architecture.drawio)

| Folder | Contents |
|---|---|
| `services/backend/app` | NestJS API and worker |
| `services/backend/app-db` | Image and setup script for the backend's PostgreSQL server |
| `services/gps-gateway/app` | Script that sends a test position |
| `services/gps-gateway/app-db` | Image and setup script for the GPS gateway's PostgreSQL server |
| `services/frontend/app` | React app with the live map, vehicles, drivers, trackers and depots |
| `packages/types` | Types the backend and frontend share, such as realtime messages, vehicles and error bodies, and the password rules |

The backend and the GPS gateway each have a `compose.yaml`. The root `compose.yaml` includes both, so run every `docker compose` command from the root.

## Set up

You need Docker, Node 22 and pnpm 11. To track a phone you also need ngrok, set up with your account token.

1. Copy `.env.example` to `.env` and replace every `change-me`. The file has a section for each service. The frontend needs no settings; `services/frontend/app/.env.example` shows how to change the map tiles.
2. Install and start the services:

   ```bash
   pnpm install
   docker compose up -d --build --wait postgres redis && docker compose up -d --build gps-gateway
   ```

   Start the local storage for photos and papers, which stands in for Cloudflare R2:

   ```bash
   docker compose --profile dev up -d --wait storage
   ```

   To browse the files, open <http://localhost:9001> and sign in with `STORAGE_ACCESS_KEY_ID` as the account and `STORAGE_SECRET_ACCESS_KEY` as the key. The values are in `.env.example`.

3. Prepare the database:

   ```bash
   pnpm --filter backend build && pnpm --filter backend db:migrate && pnpm --filter backend db:seed
   ```

   Create the bucket named in `STORAGE_BUCKET`:

   ```bash
   pnpm --filter backend storage:create-bucket
   ```

4. The GPS gateway runs Traccar, an open-source GPS tracking server. Open it at <http://localhost:8082> and register. The first account becomes the administrator.
5. In Traccar, add a device whose identifier is `PHONE_DEVICE_ID` from `.env`.
6. In your Traccar account settings, create a token and save it as `TRACCAR_TOKEN` in `.env`. Without it, new trackers cannot be added, and positions missed during an outage are not recovered.
7. Start Mailpit, which catches all mail in development, and create your account. Keep the slug, which is the one that `db:seed` uses:

   ```bash
   docker compose --profile dev up -d mailpit
   ```

   ```bash
   pnpm --filter backend company:create --slug demo-company --name "Demo Company" --email you@example.com --owner-name "Your Name"
   ```

   Start the app as described in **Run**, open <http://localhost:8025>, and follow the link in the email to choose a password. The link works for 30 minutes.

The database passwords are only read when each database is first created. Changing them in `.env` later has no effect on an existing database.

## Run

Start the API, the worker and the web app in one terminal:

```bash
pnpm dev
```

They reload when you save a file. Press Ctrl+C to stop them all. To run only one side, use `pnpm dev:backend` (API and worker) or `pnpm dev:frontend`.

Then open <http://localhost:5173>. Use this exact address, because the API refuses realtime connections from any address not in `WEB_ORIGINS`.

Send a test position:

```bash
./services/gps-gateway/app/send-position.sh "$(sed -n 's/^PHONE_DEVICE_ID=//p' .env)" 23.8103 90.4125
```

## People and companies

Nobody can sign up. A company starts with the `company:create` script above, which adds its first owner. It can run twice, and sends a new link while the owner has no password.

The owner and the other fleet admins invite and manage everyone else on the Users page, <http://localhost:5173/users>. [Spec 004](docs/specs/004-rbac-tenancy.md#access-rules) says what each role may do. In development, Mailpit catches the invitations at <http://localhost:8025>.

Everyone changes their own name, photo and password, turns on two-step sign-in and signs out their devices in Settings, <http://localhost:5173/settings>.

The script runs the built code, so run `pnpm --filter backend build` first. It needs PostgreSQL, and the mail server from `SMTP_URL`.

## Browse the databases

pgAdmin is for development and only starts when you ask for it:

```bash
docker compose --profile dev up -d pgadmin
```

Open <http://localhost:5050> and sign in as `admin@example.com` with `PGADMIN_PASSWORD` from `.env`. The servers are already listed. When you connect, enter the password from `.env`:

| Server | Password | What you see |
| --- | --- | --- |
| Backend | `APP_OWNER_PASSWORD` | One company. Tables with company data look empty until you choose it |
| Backend (all companies) | `POSTGRES_PASSWORD` | Every company |
| GPS gateway | `TRACCAR_DB_PASSWORD` | Traccar's own data |

To choose a company in **Backend**, run this first in the same Query Tool tab, with the company's slug:

```sql
SELECT set_config('app.current_company', id::text, false) FROM organization WHERE slug = 'demo-company';
```

**Backend (all companies)** signs in as `postgres`, which can change or delete anything. Use it only to look. Never put that login in `DATABASE_URL`, because the app would stop keeping companies apart.

pgAdmin reads this list only when its `pgadmin-data` volume is first created. If a server is missing from yours, add it with **Register > Server**. For **Backend (all companies)**, the host is `postgres`, the port `5432`, the maintenance database `tracker` and the username `postgres`.

## Browse the queues

The API serves Bull Board, which shows the `telemetry`, `catchup` and `file-cleanup` queues. While `pnpm dev` is running, open <http://localhost:3000/queues> and sign in with `BULL_BOARD_USERNAME` and `BULL_BOARD_PASSWORD` from `.env`. Only this Mac can connect.

The buttons change real jobs in Redis. Retrying a job is safe because each report is saved once. Deleting a waiting `telemetry` job can lose that position, unless catch-up recovers it from Traccar within 24 hours.

## Store files in Cloudflare R2

Any service with an S3 API works, because only the `STORAGE_*` settings in `.env` name one. For R2:

1. Create a bucket and leave public access off.
2. Create an R2 API token with **Object Read & Write**, for that bucket only.
3. Set `STORAGE_ENDPOINT` to `https://<account id>.r2.cloudflarestorage.com`, `STORAGE_REGION` to `auto`, and the bucket and keys to yours.

Files that are already in another storage do not move by themselves. Copy them under the same names.

## Browse the API

While `pnpm dev` is running, open <http://localhost:3000/api/docs>. The description of our own routes is also in [openapi.json](docs/contracts/openapi.json). Both are generated from the code. After you change a route or its schema, update the file:

```bash
pnpm --filter backend openapi:generate
```

The page also has the routes of Better Auth, such as sign-in, password reset and two-step sign-in. They are not in `openapi.json`, and they show Better Auth's own errors, not the codes in `@tracker/types/errors`. "Try it out" works for their `GET` routes only, because Better Auth refuses changes from addresses that are not in `WEB_ORIGINS`.

## Track a phone

1. A Cloudflare tunnel sends <https://tracker-track.nabil-shahid.xyz> to `localhost:5055`. Check that it is running. Never expose port 8082.
2. In the Traccar Client app, set the server address to `https://tracker-track.nabil-shahid.xyz`, and the device identifier to `PHONE_DEVICE_ID`.
3. Allow location "Always", turn off battery optimisation for the app, and start tracking.
4. Keep the Mac awake with `caffeinate -dims`.

To add another phone, open **Trackers** in the app and pick **Add Tracker**. It shows a code to scan with the Traccar Client app, and Traccar needs no change by hand. The code contains the address in `GPS_GATEWAY_PUBLIC_URL`.

## Open the map from another device

A Cloudflare tunnel sends <https://tracker-web.nabil-shahid.xyz> to `localhost:5173`. The frontend passes `/realtime` and `/api/v1` to the API, so the API needs no tunnel and stays on port 3000, reachable only from this Mac.

Set `APP_URL` to that address, because links in emails go there and an https address makes the session cookie secure. People must sign in to see vehicles. Keep the Cloudflare Access policy as well, because the tunnel serves the development server, which also gives out the frontend's source code.

To use a different address, change `APP_URL` and `WEB_ORIGINS` in `.env` and `allowedHosts` in `services/frontend/app/vite.config.ts`.

## Test

```bash
pnpm test
```

The integration tests need PostgreSQL, Redis and the `storage` container running. They use the `tracker_test` database and delete everything in it. Files go to the local `tracker-test` bucket, never to the storage in `.env`.

```bash
pnpm test:int
```

## Limits for now

- Someone who loses both their phone and their recovery codes cannot sign in, and no screen or script turns two-step sign-in off for them.
- A person in two companies always opens the one they joined first.
- Anyone who knows an email address can lock that account for 15 minutes by typing wrong passwords. A password reset unlocks it.
- The Terms and Privacy Policy named on the invitation page do not exist yet.
- Catch-up looks back 24 hours, so a longer outage leaves a gap in the history.
- The map background comes from OpenFreeMap. Check its commercial terms, or choose another provider, before a public demo.
