# GPS gateway

Runs Traccar, an open-source GPS tracking server. It receives phone and GPS tracker positions on port 5055 and forwards each one to the backend's `POST /api/v1/telemetry`. It is a stock Docker image, so there is no application code here. Project-wide rules and commands are in the root `CLAUDE.md`.

- `app/send-position.sh`: sends a test position.
- `app-db/`: the image and setup script for Traccar's own PostgreSQL server, `gps-gateway-db`. It has no port open on the Mac.
- `compose.yaml`: the `gps-gateway` and `gps-gateway-db` containers. All Traccar settings are environment variables here.

## Commands

Run these from the repository root.

```bash
docker compose up -d gps-gateway

# Send a test position through Traccar
./services/gps-gateway/app/send-position.sh "$(sed -n 's/^PHONE_DEVICE_ID=//p' .env)" 23.8103 90.4125
```

## Gotchas

- The folder and containers are named for their role. The `TRACCAR_*` settings, the `traccar` database and role, the volumes and the backend's `TraccarAdapter` keep the product name. Renaming the `traccar-db-data` volume would start with an empty database.
- Traccar sends a position again when the backend answers with an error (`FORWARD_RETRY_ENABLE`). The backend's ingest responses depend on this.
- Every forwarded position carries `INGEST_SECRET` in the `X-Ingest-Secret` header, and the API checks it.
- Never expose the admin page on port 8082. Phones only need 5055, which they reach through a tunnel.
