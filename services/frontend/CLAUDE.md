# Frontend

React and MapLibre live map, built with Vite. The code is in `app/`:

- `app/src/router.tsx`: every route, and which ones need a session.
- `app/src/auth/`: the sign-in, password and invitation screens, in `pages/`.
- `app/src/layout/`: the side menu and page header around every tab. `tabs.ts` lists the tabs.
- `app/src/dashboard/`: the Dashboard tab, which shows the map.
- `app/src/realtime/`: the map and the realtime connection.
- `app/src/components/ui/`: shadcn/ui components, restyled to the design. Add one with `pnpm dlx shadcn@latest add <name>` from `app/`.
- `app/src/lib/api.ts`: REST calls. It throws `ApiError` with the error's `code` and `params`.

Unit tests go in a `__test__/` folder beside the code they test. Project-wide rules and commands are in the root `CLAUDE.md`.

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
- Vite passes `/realtime` to the API on port 3000 (or `API_PORT`), so the browser never needs to reach the API directly.
- Vite also passes `/api/v1`. Never widen it to `/api`. `/api/docs` has no login, and the Cloudflare tunnel would make it public.
- To serve the map from another address, change `APP_URL` and `WEB_ORIGINS` in the root `.env` and `allowedHosts` in `app/vite.config.ts`.
- Choose the text for an error from its `code` in `app/src/auth/problems.ts`. Never show the API's `message`. The origin check and the rate limit have no code of ours and arrive as `HTTP_<status>`.
- Never put an email address in a URL. The screens pass it on through `tab-memory.ts`.
- Pass a `redirect` from the address bar through `safeRedirect`. In `validateSearch`, set a refused value to `undefined`: the router puts back the raw value for a key you leave out.
- Pages for people who are signed out have `beforeLoad: guestsOnly` in `router.tsx`. Add new ones to the list in `src/__test__/router.spec.ts`.
- Tabs are children of `appRoute` in `router.tsx`, which checks the session. To build one, replace its `emptyTab` there with a route of its own. A new tab also needs an entry in `layout/tabs.ts`. Set `live` there only when the tab shows live data.
- `AppLayout` holds the one realtime connection, which stays open when the tab changes. In a tab, read vehicles with `useLiveFleet`, never `useRealtimeVehicles`.
- Colours, sizes and type are variables in `app/src/index.css`, under shadcn's names. Use those, not raw colours or `dark:`. `text-link` is a whole link style with an underline on hover. For its colour alone, use `text-(--link)`.
- `cn` does not know the type styles in `index.css`, such as `caption` and `body`, so it keeps a `text-sm` or `leading-*` beside them, and that one wins. Do not put both on an element unless you want that.
- `app/src/lib/theme.ts` sets `data-theme` on `<html>`. It follows the system until the person picks the other theme, which stays in `localStorage`. Never use `prefers-color-scheme` in styles. The script in `index.html` repeats the rule for the first paint, so change both together.
- The map follows them too. `map-style.ts` reads the variables for the base map, and `map.css` styles the markers, popups and controls. To change the tile provider, set `VITE_MAP_TILES_URL` to a TileJSON address with OpenMapTiles-schema tiles.
- MapLibre reports a bad style only in the browser console, and the map is then blank with its markers. After a change to `map-style.ts`, open the map in both themes.
- Show a missing value as missing, never as a default. For example, unknown ignition shows as "Not available".
- MapLibre needs the explicit `setWorkerUrl` call in `RealtimeMap.tsx`. Without it the map is blank under Vite.
