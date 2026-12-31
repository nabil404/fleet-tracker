# Frontend

React app with the MapLibre live map and the trackers, built with Vite. The code is in `app/`.

## Folder structure

Keep to this structure when you add or move code.

```
app/src/
├── components/
│   ├── ui/              # shadcn/ui components, restyled to the design. No data fetching, no app state
│   └── logo.tsx         # shared by features, and not from shadcn
├── features/            # one folder for each domain
│   ├── auth/            # sign-in, password and invitation screens
│   ├── fleet/           # Dashboard tab with the map, and the realtime connection
│   ├── layout/          # side menu and page header around every tab. tabs.ts lists the tabs
│   └── trackers/        # Trackers tab: the list, details, Add Tracker and Edit
├── routes/              # one file for each address
│   ├── __root.tsx
│   ├── (auth)/          # pages outside the app
│   ├── _app/            # tabs, which need a session. route.tsx checks it
│   └── routeTree.gen.ts # generated
├── i18n/                # index.ts, resources.ts
│   ├── locales/en/      # text on screen: one file for each feature, and common.json for what they share
│   └── status-keys.ts   # text for codes, such as roles
├── types/               # i18next.d.ts, which makes translation keys typed
├── lib/                 # code that belongs to no feature
│   ├── api.ts           # REST calls. Throws ApiError
│   ├── api-error.ts     # ApiError, with the error's code and params
│   ├── toast.ts         # messages at the bottom of the screen
│   ├── truck.ts         # the truck on the live map and the sign-in pages, with truck.css
│   └── form.ts, format.ts, theme.ts
├── index.css            # Tailwind entry and design variables
├── router.ts            # createRouter and the QueryClient
└── main.tsx             # providers
```

A feature owns everything about its domain:

```
features/<name>/
├── pages/               # what a route shows
├── components/          # parts of pages
├── hooks/
├── lib/                 # code without React
├── queries.ts           # query options, and query and mutation hooks
└── index.ts             # what other code may import
```

Leave out what a feature does not need. `fleet` has no `queries.ts`, because its data comes over the WebSocket. `layout` is small, so it has only `components/`, `tabs.ts` and `index.ts`.

The folder names `(auth)` and `_app` are not part of an address. Add a shadcn/ui component with `pnpm dlx shadcn@latest add <name>` from `app/`.

Component files in `features/` have PascalCase names. Every other file is kebab-case. Unit tests go in a `__test__/` folder beside the code they test. Project-wide rules and commands are in the root `CLAUDE.md`.

## Commands

Run these from the repository root.

```bash
pnpm dev:frontend                   # http://localhost:5173
pnpm --filter frontend build        # also type-checks
pnpm --filter frontend lint
pnpm --filter frontend test

# One test file
pnpm --filter frontend exec vitest run src/features/fleet/lib/__test__/vehicle-state.spec.ts
```

## Gotchas

- Import a feature only through its `index.ts`, as `@/features/<name>`. Lint refuses any path below that. Inside a feature, use relative imports.
- `features/fleet/index.ts` loads `DashboardPage` lazily. Never export `RealtimeMap` there: MapLibre would then load with every page, sign-in included.
- Never edit `routes/routeTree.gen.ts`. The dev server, the build and the tests write it. Commit it with the route it belongs to.
- Put text in `i18n/locales/en/`, never in a component. A wrong key fails the build. Use `Trans` for text with a link or a styled part inside, and pass a person's data to it as a component, as `CheckEmailPage.tsx` does.
- Show a short message with `lib/toast.ts`. Create `lib/utils.ts` for the first shared helper. `cn` comes from the `cn` package.
- Open the map at exactly <http://localhost:5173>. The API refuses origins not in `WEB_ORIGINS`.
- Vite passes `/realtime` to the API on port 3000 (or `API_PORT`), so the browser never needs to reach the API directly.
- Vite also passes `/api/v1`. Never widen it to `/api`. `/api/docs` has no login, and the Cloudflare tunnel would make it public.
- To serve the map from another address, change `APP_URL` and `WEB_ORIGINS` in the root `.env` and `allowedHosts` in `app/vite.config.ts`.
- Choose the text for an error from its `code` in `features/auth/lib/problems.ts`, which returns a key under `problems` in `auth.json`. Never show the API's `message`. The origin check and the rate limit have no code of ours and arrive as `HTTP_<status>`.
- Never put a tracker number in this app's addresses. Whoever has it can send positions. The address has the tracker's `id`, and the search text stays in `TrackersLayout`, because people paste numbers into it.
- Trackers problems have their own `features/trackers/lib/problems.ts`, with the text in `trackers.json`.
- Never put an email address in a URL. The screens pass it on through `features/auth/lib/tab-memory.ts`.
- Pass a `redirect` from the address bar through `safeRedirect`. In `validateSearch`, set a refused value to `undefined`: the router puts back the raw value for a key you leave out.
- A route's id includes its folder, its address does not: `getRouteApi('/(auth)/sign-in')`, but `<Link to="/sign-in">`.
- Pages for people who are signed out have `beforeLoad: guestsOnly` in their route file. Add new ones to the list in `src/__test__/router.spec.ts`.
- Tabs are the files in `routes/_app/`. Their parent, `routes/_app/route.tsx`, checks the session. To build a tab, replace `EmptyTab` in its route file with a component from a feature. A new tab also needs an entry in `features/layout/tabs.ts`. Set `live` there only when the tab shows live data, `roles` when not everyone has it, and `ownToolbar` when the page draws its own toolbar. `roles` only hides the tab: its route also needs a guard, such as `managersOnly`.
- `AppLayout` puts the one realtime connection, `LiveFleetProvider`, around every tab, so it stays open when the tab changes. In a tab, read vehicles with `useLiveFleet`, never `useRealtimeVehicles`.
- The tabs scroll inside `<main>`, not the window. The router scrolls it to the top for each new address. Use `resetScroll: false` when only the search part changes and the page should stay where it is. The list's pager does its own scrolling, to the top of the list.
- A form asks before it loses changes with `useDiscardCheck`. Go on after a save with `ignoreBlocker: true`, or it asks then too.
- Lists come in pages, so a plain select would miss some. Use `SearchPicker`, which lets the API search.
- Give an icon button in `features/layout/` its hint with `Hint`, never `title`. It needs the `TooltipProvider` in `AppLayout`, so a tooltip outside the tabs needs a provider of its own.
- The vehicle popup opens on hover, and with a tap or Enter. Keep `closeButton: false`: MapLibre moves the focus to that button each time the popup opens.
- Colours, sizes and type are variables in `app/src/index.css`, under shadcn's names. Use those, not raw colours or `dark:`. `text-link` is a whole link style with an underline on hover. For its colour alone, use `text-(--link)`.
- `cn` does not know the type styles in `index.css`, such as `caption` and `body`, so it keeps a `text-sm` or `leading-*` beside them, and that one wins. Do not put both on an element unless you want that.
- `app/src/lib/theme.ts` sets `data-theme` on `<html>`. It follows the system until the person picks the other theme, which stays in `localStorage`. Never use `prefers-color-scheme` in styles. The script in `index.html` repeats the rule for the first paint, so change both together.
- The map follows them too. `map-style.ts` reads the variables for the base map, and `map.css` styles the markers, popups and controls. To change the tile provider, set `VITE_MAP_TILES_URL` to a TileJSON address with OpenMapTiles-schema tiles.
- MapLibre reports a bad style only in the browser console, and the map is then blank with its markers. After a change to `map-style.ts`, open the map in both themes.
- Show a missing value as missing, never as a default. For example, unknown ignition shows as "Not available".
- MapLibre needs the explicit `setWorkerUrl` call in `RealtimeMap.tsx`. Without it the map is blank under Vite.
