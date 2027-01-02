# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

It covers the whole project. Each service has its own `CLAUDE.md` with its commands, behaviour and gotchas. Read it before working on that service, and put service-specific instructions there, not here.

## Project rules

- Do not commit unless the user asks.
- Integration tests (`pnpm test:int`) wipe the `tracker_test` database. Never point them at `tracker`, which holds real data.

## Project structure

| Path | Contents |
| --- | --- |
| `services/backend/` | NestJS API and worker, PostgreSQL, Redis and the local file storage. See [CLAUDE.md](services/backend/CLAUDE.md) |
| `services/frontend/` | React app: the MapLibre live map, and the vehicles, drivers, trackers, depots and users. See [CLAUDE.md](services/frontend/CLAUDE.md) |
| `services/gps-gateway/` | GPS gateway (Traccar), which receives positions, and its PostgreSQL server. See [CLAUDE.md](services/gps-gateway/CLAUDE.md) |
| `packages/types/` | Types the backend and frontend share. `@tracker/types/realtime` has the WebSocket messages, `@tracker/types/errors` the REST error body, `@tracker/types/company` the roles and invitations, `@tracker/types/access` what each role may see and change, `@tracker/types/users` the people and open invitations, `@tracker/types/me` the security and devices of the signed-in person, `@tracker/types/trackers` the trackers, `@tracker/types/vehicles`, `@tracker/types/drivers` and `@tracker/types/depots` the fleet, `@tracker/types/trips` the trip that a vehicle or driver shows, `@tracker/types/pagination` the shape of every list, and `@tracker/types/password` the password rules |
| `docs/` | Architecture, decision records, contracts and specs |
| `compose.yaml` | Includes the backend and GPS gateway `compose.yaml` files and adds pgAdmin |
| `.env` | All settings, with a section for each service |

In a service folder, `app/` holds the code, `app-db/` the database image, and `compose.yaml` the containers. The frontend has only `app/`.

How a position reaches the map:

```sh
Phone -> GPS gateway (Traccar in Docker, :5055) -> POST /api/v1/telemetry (API) -> convert -> BullMQ "telemetry" queue
  -> worker: note the last signal, find the vehicle, save once -> Redis pub/sub realtime:<companyId>
  -> WebSocket /realtime (API) -> React + MapLibre map
```

The architecture diagram is `docs/architecture/architecture.drawio`, exported to `docs/architecture/architecture.drawio.png`.

## Commands

Run these, and every `docker compose` command, from the repository root. First-time setup is in `README.md`.

```bash
# Services
docker compose up -d --wait postgres redis && docker compose up -d gps-gateway
docker compose --profile dev up -d pgadmin   # optional database browser, http://localhost:5050
docker compose --profile dev up -d mailpit   # catches mail in development, http://localhost:8025
docker compose --profile dev up -d storage   # photos and papers, in place of Cloudflare R2. Console: http://localhost:9001

# Development, with hot reload
pnpm dev                            # API, worker and frontend
pnpm dev:backend                    # only the API and worker. Bull Board: http://localhost:3000/queues
pnpm dev:frontend                   # only the web app, http://localhost:5173

# Checks for the whole workspace
pnpm build
pnpm test                           # unit tests, no services needed
pnpm test:int                       # needs PostgreSQL, Redis, storage and .env
```

Database passwords in `.env` are only read when each PostgreSQL volume is first created. The same applies to `PGADMIN_PASSWORD` and the `pgadmin-data` volume.
