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
7. Start Mailpit, which catches all mail in development, and create your account. Use the value of `DEMO_COMPANY_ID` as the slug:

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

Invite someone to a company. The roles are `admin`, `manager` and `dispatcher`, and [spec 004](docs/specs/004-rbac-tenancy.md#access-rules) says what each may do. Add `--depot "North Depot"` to let a manager or dispatcher change only that depot:

```bash
pnpm --filter backend company:invite --slug demo-company --email teammate@example.com --role dispatcher
```

Change the role or depot of someone in the company. Without `--depot` they get every depot:

```bash
pnpm --filter backend company:set-role --slug demo-company --email teammate@example.com --role manager --depot "North Depot"
```

A company has one owner, whose role these scripts do not change.

Turn on two-step sign-in for a person. The script asks for their password and a code from their authenticator app:

```bash
pnpm --filter backend two-step:enable --email you@example.com
```

The scripts run the built code, so run `pnpm --filter backend build` first. They need PostgreSQL, and the mail server from `SMTP_URL`.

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

To choose a company in **Backend**, run this first in the same Query Tool tab, with the company's ID:

```sql
SELECT set_config('app.current_company', 'demo-company', false);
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

While `pnpm dev` is running, open <http://localhost:3000/api/docs>. The same description is in [openapi.json](docs/contracts/openapi.json). Both are generated from the code. After you change a route or its schema, update the file:

```bash
pnpm --filter backend openapi:generate
```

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

- Inviting people and turning on two-step sign-in have an API and a script, but no screen.
- A person in two companies always opens the one they joined first.
- Anyone who knows an email address can lock that account for 15 minutes by typing wrong passwords. A password reset unlocks it.
- The Terms and Privacy Policy named on the invitation page do not exist yet.
- Catch-up looks back 24 hours, so a longer outage leaves a gap in the history.
- The map background comes from OpenFreeMap. Check its commercial terms, or choose another provider, before a public demo.
