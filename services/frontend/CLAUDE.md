# Frontend

React app with the MapLibre live map, the vehicles, drivers, trackers, depots and users, and each person's settings, built with Vite. The code is in `app/`.

## Folder structure

Keep to this structure when you add or move code.

```
app/src/
├── components/
│   ├── ui/              # shadcn/ui components, restyled to the design. No data fetching, no app state
│   ├── list/            # parts of a list page: toolbar, tabs, table, rows, cards, pager, details, trip box, history and its trips, skeletons
│   ├── form/            # parts of a form page: bar, fields, SearchPicker, file button, password rules, popup that asks, skeletons
│   ├── page-skeleton.tsx # around every skeleton of a page, and the parts they share
│   └── bar.ts, breadcrumb.tsx, logo.tsx, panel.tsx, status-label.tsx, driver-photo.tsx, initials.tsx
├── features/            # one folder for each domain
│   ├── auth/            # sign-in, password and invitation screens
│   ├── depots/          # Depots tab: the list with a map, Add and Edit
│   ├── drivers/         # Drivers tab: the list, details, Add and Edit
│   ├── fleet/           # Dashboard tab with the map, and the realtime connection
│   ├── layout/          # side menu and page header around every tab. tabs.ts lists the tabs
│   ├── settings/        # Settings tab, for everyone: Profile, Security, Preferences and Devices
│   ├── trackers/        # Trackers tab: the list, details, Add Tracker and Edit
│   ├── users/           # Users tab, for admins: the list, details, Invite, Edit and Transfer Ownership
│   └── vehicles/        # Vehicles tab: the list, details, Add and Edit
├── hooks/               # hooks that several features use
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
│   ├── fleet-cache.ts   # query keys, and refreshFleet after a change
│   ├── fleet-problems.ts # text for the errors of trackers, vehicles, drivers, depots and users
│   ├── choices.ts       # what a SearchPicker offers
│   ├── address-depots.ts # the depot filter in the address
│   ├── expiry.ts        # text and colour for the dates of papers and licenses
│   ├── trip-text.ts     # when a trip leaves, in words
│   ├── files.ts         # uploads: which files, and their request body
│   ├── map/             # createMap, MapBoundary, the base map's style and map.css. Brings MapLibre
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

Code that two features need goes in `components/`, `hooks/` or `lib/`. A feature does not import another one for it.

Leave out what a feature does not need. `fleet` gets its vehicles over the WebSocket, so its `queries.ts` has only the depots. `layout` is small, so it has only `components/`, `tabs.ts` and `index.ts`.

The folder names `(auth)` and `_app` are not part of an address. Add a shadcn/ui component with `pnpm dlx shadcn@latest add <name>` from `app/`.

Component files in `features/` have PascalCase names. Every other file is kebab-case. Unit tests go in a `__test__/` folder beside the code they test. Tests of whole pages use `src/__test__/whole-app.tsx`, and `fake-fleet.ts` for an API in memory. Project-wide rules and commands are in the root `CLAUDE.md`.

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
- `features/fleet/index.ts` loads `DashboardPage` lazily. Never export `RealtimeMap` there: MapLibre would then load with every page, sign-in included. For the same reason, import `lib/map/` only from pages that load lazily. After such a change, check in the build that MapLibre, the file of about 1 MB, is not the `index-*.js`.
- Never edit `routes/routeTree.gen.ts`. The dev server, the build and the tests write it. Commit it with the route it belongs to.
- Put text in `i18n/locales/en/`, never in a component. A wrong key fails the build. Use `Trans` for text with a link or a styled part inside, and pass a person's data to it as a component, as `CheckEmailPage.tsx` does.
- Show a short message with `lib/toast.ts`. Create `lib/utils.ts` for the first shared helper. `cn` comes from the `cn` package.
- Open the map at exactly <http://localhost:5173>. The API refuses origins not in `WEB_ORIGINS`.
- Vite passes `/realtime` to the API on port 3000 (or `API_PORT`), so the browser never needs to reach the API directly.
- Vite also passes `/api/v1`. Never widen it to `/api`. `/api/docs` has no login, and the Cloudflare tunnel would make it public.
- To serve the map from another address, change `APP_URL` and `WEB_ORIGINS` in the root `.env` and `allowedHosts` in `app/vite.config.ts`.
- Choose the text for an error from its `code` in `features/auth/lib/problems.ts`, which returns a key under `problems` in `auth.json`. Never show the API's `message`. The origin check and the rate limit have no code of ours and arrive as `HTTP_<status>`.
- Never put a tracker number in this app's addresses. Whoever has it can send positions. The address has the tracker's `id`. On Trackers, Drivers and Users the search text stays in `ListLayout`, because people paste tracker numbers, phone numbers and emails into it. Only Vehicles and Depots have it in the address, as `q`, with `useAddressSearch`.
- The errors of trackers, vehicles, drivers, depots, users and files have their text in `lib/fleet-problems.ts` and `common.json`. After a failed save, `showRefusal` puts it under the field it is about.
- Make every change to the fleet with `useFleetChange` or `useRemoval`. They refresh trackers, vehicles, drivers, depots and users together, because one change shows on several pages. For a change that is not a removal but offers Undo, use `useUndoable`.
- An edit sends only the fields that changed (`changesOf`), so it does not undo what someone else changed in the meantime.
- A form that opens inside a page, and closes without leaving it, uses `useDiscard` in place of `useDiscardCheck`. Its `close` asks first.
- A form uploads its files after it saves the record. When an upload fails, the record stays saved and Edit is open, so say which file failed.
- `Button` is `type="button"` unless you say `type="submit"`. While it does its work, give it `busy`, not `disabled`: a ring turns beside its words. A button that saves a form also changes its words, such as Save to Saving, and `FormColumns` dims the fields with its own `busy`.
- A page shows a skeleton while it loads, never the word "Loading". Its route has it as `pendingComponent`, for the time the code takes, and the page shows the same one until its first data is there. In a list that is `useFirstLoad`, which keeps the toolbar during a later search. In a form it is the `skeleton` of `FormPlaceholder`.
- A feature's skeletons are in its `components/Skeletons.tsx`. Export them from `index.ts` as they are, not lazily, because they stand in for the code that loads. Nothing may move when the data arrives, so after a change to a form or a card, change its skeleton too. `PageSkeleton` goes around each one. It tells a screen reader, and puts Loading in the page header.
- The columns of a list are in the feature's `lib/list-shape.ts`. The table and its skeleton both read them there. A cell of an `extra` column needs `@max-[921px]:hidden` itself.
- `useAccess` says what the person may change. `mayEdit(area)` goes by the role. `ownDepots` is the list they may change, or null for every depot. `lockedTo(depotId)` names those depots when something is in another one, for the sentence that stands in place of the buttons. Use `useTrackerLock` for a tracker, and `DepotField` for the depot in a form.
- On the Users page, `rightsOver(me, user)` says what the admin may do with a person. After a change to the signed-in person's own name, photo or role, call `useRefreshMe`, or the header and the menu keep the old one.
- A dispatcher gets no whole tracker number, so show it with `trackerNumber` from `lib/tracker-number.ts`.
- Never put an email address in a URL. The screens pass it on through `features/auth/lib/tab-memory.ts`.
- Pass a `redirect` from the address bar through `safeRedirect`. In `validateSearch`, set a refused value to `undefined`: the router puts back the raw value for a key you leave out.
- A route's id includes its folder, its address does not: `getRouteApi('/(auth)/sign-in')`, but `<Link to="/sign-in">`.
- Pages for people who are signed out have `beforeLoad: guestsOnly` in their route file. Add new ones to the list in `src/__test__/router.spec.ts`.
- Tabs are the files in `routes/_app/`. Their parent, `routes/_app/route.tsx`, checks the session. To build a tab, replace `EmptyTab` in its route file with a component from a feature. A new tab also needs an entry in one of the groups in `features/layout/tabs.ts`. Set `live` there only when the tab shows live data, `area` when not everyone has it, and `ownToolbar` when the page draws its own toolbar. `area` only hides the tab: its route also needs `requireAccess('view', area)` as its loader. A form's route needs `requireAccess('edit', area)`.
- `AppLayout` puts the one realtime connection, `LiveFleetProvider`, around every tab, so it stays open when the tab changes. In a tab, read vehicles with `useLiveFleet`, never `useRealtimeVehicles`. When the server refuses the connection, the app asks who is signed in and connects again if the person still is: turning two-step sign-in on or off replaces their session.
- The tabs scroll inside `<main>`, not the window. The wide page header is above `<main>`, so it stays in view. On a phone the header is inside and scrolls away. The router scrolls `<main>` to the top for each new address. Use `resetScroll: false` when only the search part changes and the page should stay where it is. The list's pager does its own scrolling, to the top of the list.
- `ListToolbar` stays in view and puts its height on `<main>` as `--toolbar-height`. Place anything else that sticks on a list page below it, as `list-with-details.tsx` does.
- A form asks before it loses changes with `useDiscardCheck`. Go on after a save with `ignoreBlocker: true`, or it asks then too.
- The open side menu takes 156px from a page, so the window's width does not tell how much room there is. Put `@container` on the page and use container widths (`@min-[…]:`). For a panel beside a list, use `beside:` from `index.css`. A panel never floats over the list.
- A list never opens a row by itself. The open row is the one in the address, such as `?tracker=<id>`, which a click puts there. Depots shows its map with every pin before that.
- Lists come in pages, so a `SelectField` would miss some. Use `SearchPicker`, or `FormPicker` in a form, which let the API search.
- For several choices use `MultiPicker`, in the same file as `SearchPicker`. Its list has checkboxes and stays open. `DepotFilter` limits a list with it, and `DepotsField` sets a person's depots. In the address and the API the filter is `depotId`, a list. Without it every depot counts, also vehicles without one. Picking all of them removes it, and only `DepotFilter` keeps the boxes ticked, until the list closes.
- For a short, fixed list use `SelectField`, or `FormSelect` in a form. Never use a native `<select>`, which opens the browser's own list. The look of every dropdown is in `components/ui/dropdown.ts`. The design system's `Select` has the same look, so change both together.
- Give an icon button in `features/layout/` its hint with `Hint`, never `title`. It needs the `TooltipProvider` in `AppLayout`, so a tooltip outside the tabs needs a provider of its own.
- The vehicle popup opens on hover, and with a tap or Enter. Keep `closeButton: false`: MapLibre moves the focus to that button each time the popup opens.
- Colours, sizes and type are variables in `app/src/index.css`, under shadcn's names. Use those, not raw colours or `dark:`. `text-link` is a whole link style with an underline on hover. For its colour alone, use `text-(--link)`.
- There are three fonts, which ship with the app through `@fontsource`. IBM Plex Sans is the default. Put `data` beside a type style to set an ID, a plate, a license or tracker number, coordinates, a speed, a distance or the clock in IBM Plex Mono. Use `font-condensed`, Barlow Semi Condensed, for status words and text on a map. For another weight, add its import to `main.tsx`.
- The app's icons are the source for the design system, which has the same Lucide drawings. After an update of `lucide-react`, or a new menu icon, update the design system too.
- `cn` does not know the type styles in `index.css`, such as `caption` and `body`, so it keeps a `text-sm` or `leading-*` beside them, and that one wins. Do not put both on an element unless you want that.
- `app/src/lib/theme.ts` sets `data-theme` on `<html>`. It follows the system until the person picks a theme in Settings or with the switch in the menu. The choice stays in `localStorage`. Never use `prefers-color-scheme` in styles. The script in `index.html` repeats the rule for the first paint, so change both together.
- The maps follow them too. `lib/map/map-style.ts` reads the variables for the base map, and `lib/map/map.css` styles the controls and popups. The live map's `map.css` has its markers, and `lib/map/depot-pin.css` the depots' signs on both maps. To change the tile provider, set `VITE_MAP_TILES_URL` to a TileJSON address with OpenMapTiles-schema tiles.
- MapLibre reports a bad style only in the browser console, and the map is then blank with its markers. After a change to `map-style.ts`, open the live map and the Depots page in both themes. In a hidden browser window the streets take many seconds to appear.
- Show a missing value as missing, never as a default. For example, unknown ignition shows as "Not available".
- Put `MapBoundary` from `lib/map/` around every map. In a browser without WebGL2, MapLibre throws, and without the boundary the whole page is replaced by Could Not Open.
- MapLibre needs the explicit `setWorkerUrl` call in `lib/map/create-map.ts`. Without it the map is blank under Vite.
