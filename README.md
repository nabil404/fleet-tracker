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
| `services/frontend/app` | React live map |
| `packages/types` | Types the backend and frontend share, such as realtime messages and error bodies |

The backend and the GPS gateway each have a `compose.yaml`. The root `compose.yaml` includes both, so run every `docker compose` command from the root.

## Set up

You need Docker, Node 22 and pnpm 11. To track a phone you also need ngrok, set up with your account token.

1. Copy `.env.example` to `.env` and replace every `change-me`. The file has a section for each service. The frontend needs no settings; `services/frontend/app/.env.example` shows how to change the map style.
2. Install and start the services:

   ```bash
   pnpm install
   docker compose up -d --build --wait postgres redis && docker compose up -d --build gps-gateway
   ```

3. Prepare the database:

   ```bash
   pnpm --filter backend build && pnpm --filter backend db:migrate && pnpm --filter backend db:seed
   ```

4. The GPS gateway runs Traccar, an open-source GPS tracking server. Open it at <http://localhost:8082> and register. The first account becomes the administrator.
5. In Traccar, add a device whose identifier is `PHONE_DEVICE_ID` from `.env`.
6. In your Traccar account settings, create a token and save it as `TRACCAR_TOKEN` in `.env`. Without it, positions missed during an outage are not recovered.

The database passwords are only read when each database is first created. Changing them in `.env` later has no effect on an existing database.

## Run

Start the API, the worker and the live map in one terminal:

```bash
pnpm dev
```

They reload when you save a file. Press Ctrl+C to stop them all. To run only one side, use `pnpm dev:backend` (API and worker) or `pnpm dev:frontend`.

Then open <http://localhost:5173>. Use this exact address, because the API refuses realtime connections from any address not in `WEB_ORIGINS`.

Send a test position:

```bash
./services/gps-gateway/app/send-position.sh "$(sed -n 's/^PHONE_DEVICE_ID=//p' .env)" 23.8103 90.4125
```

## Browse the databases

pgAdmin is for development and only starts when you ask for it:

```bash
docker compose --profile dev up -d pgadmin
```

Open <http://localhost:5050> and sign in as `admin@example.com` with `PGADMIN_PASSWORD` from `.env`. Both servers are already listed. When you connect, enter `APP_OWNER_PASSWORD` for Backend or `TRACCAR_DB_PASSWORD` for GPS gateway.

## Browse the queues

The API serves Bull Board, which shows the `telemetry` and `catchup` queues. While `pnpm dev` is running, open <http://localhost:3000/queues> and sign in with `BULL_BOARD_USERNAME` and `BULL_BOARD_PASSWORD` from `.env`. Only this Mac can connect.

The buttons change real jobs in Redis. Retrying a job is safe because each report is saved once. Deleting a waiting `telemetry` job can lose that position, unless catch-up recovers it from Traccar within 24 hours.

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

## Open the map from another device

A Cloudflare tunnel sends <https://tracker-web.nabil-shahid.xyz> to `localhost:5173`. The frontend passes `/realtime` to the API, so the API needs no tunnel and stays on port 3000, reachable only from this Mac.

There is no login yet, so protect the address with a Cloudflare Access policy before you start the frontend. Without one, anyone with the address can see the live vehicle positions.

To use a different address, change `WEB_ORIGINS` in `.env` and `allowedHosts` in `services/frontend/app/vite.config.ts`.

## Test

```bash
pnpm test
```

The integration tests need PostgreSQL and Redis running. They use the `tracker_test` database and delete everything in it.

```bash
pnpm test:int
```

## Limits for now

- There is no login. The map shows one demo company. Outside this Mac, only Cloudflare Access protects it.
- Catch-up looks back 24 hours, so a longer outage leaves a gap in the history.
- The map background comes from OpenFreeMap. Check its commercial terms, or choose another provider, before a public demo.
