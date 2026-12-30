# Frontend

React and MapLibre live map, built with Vite. The code is in `app/`; the map and its realtime connection are in `app/src/realtime/`. Unit tests go in a `__test__/` folder beside the code they test. Project-wide rules and commands are in the root `CLAUDE.md`.

## Commands

Run these from the repository root.

```bash
pnpm dev:frontend                   # http://localhost:5173
pnpm --filter frontend build        # also type-checks
pnpm --filter frontend lint
pnpm --filter frontend test

# One test file
pnpm --filter frontend exec vitest run src/realtime/__test__/vehicle-state.spec.ts
```

## Gotchas

- Open the map at exactly <http://localhost:5173>. The API refuses origins not in `WEB_ORIGINS`.
- Vite passes `/realtime` to the API on port 3000, so the browser never needs to reach the API directly.
- When you add REST calls, proxy `/api/v1`, not `/api`. `/api/docs` has no login, and the Cloudflare tunnel would make it public.
- To serve the map from another address, change both `WEB_ORIGINS` in the root `.env` and `allowedHosts` in `app/vite.config.ts`.
- Show a missing value as missing, never as a default. For example, unknown ignition shows as "Not available".
- MapLibre needs the explicit `setWorkerUrl` call in `RealtimeMap.tsx`. Without it the map is blank under Vite.
