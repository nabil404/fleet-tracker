---
name: docs-sync
description: Use when a feature or fix in this repo is finished, before committing or opening a PR, or when the user asks whether docs are up to date, in sync or stale, or says "check the docs", "update the docs for this change" or "did I miss any docs". Covers the CLAUDE.md files, README.md, and docs/ (architecture, ADRs, contracts, specs, verification).
---

# Docs sync

Docs should change together with the code they describe. This skill finds each
doc that the current change makes wrong or incomplete, reports it with evidence,
then fixes the doc. It never changes code to match a doc.

`docs/superpowers/` holds local, gitignored plans. Do not read, check, edit or
link to it.

## 1. Scope the change

By default, the change is the commits since the merge-base with `main`, plus
staged, unstaged and untracked files. On `main` itself, that is only the
uncommitted work. If the user names a commit or range, use that instead.

Run the helper script from the repository root:

```bash
bash .claude/skills/docs-sync/scripts/related-docs.sh
```

For the last commit plus any uncommitted work, add `--base HEAD~1`.

The script lists the changed docs and, for each changed code file, the docs that
name it: `✓` if the doc is part of the change, `·` if it is not. These are only
candidates. A doc that names a file can still be right, and a doc that names
nothing can be wrong. Read the diff with `git diff <base>`, using the base the
script prints, and read untracked files in full.

## 2. Find what is now wrong

For each change, ask what a reader of the docs would now get wrong.

| The diff changes | Check |
| --- | --- |
| A route, status code, request or response shape in a controller | Run `pnpm --filter backend openapi:generate`, never edit `docs/contracts/openapi.json` by hand. Then check **API answers** in `docs/specs/001-gps-ingestion.md` |
| `traccarPayloadSchema` or the Traccar adapter | Run the same command. Then check **Packet format** in spec 001 |
| Queueing, deduplication, late positions, retries or catch-up | Spec 001, and **Behaviour that spans several files** in `services/backend/CLAUDE.md` |
| `packages/types/errors.d.ts` or `src/common/errors/` | Run the same command. Then check **Error Response** in the `rest-api-design` skill's `references/response-formats.md` |
| The WebSocket gateway or `packages/types/realtime.d.ts` | **WebSocket** in `docs/architecture/system-overview.md` |
| `src/db/schema.ts`, a migration or a database role | **Database topology** in `system-overview.md`, and **Gotchas** in `services/backend/CLAUDE.md` |
| Trips, geofences, or login and roles | Spec 002, 003 or 004, including its status line and any open decisions it settles |
| A new position source, or a decision that an ADR records | The ADRs in `docs/architecture/adrs/`, and spec 001 |
| Tests for ingestion, catch-up or the live map | The matching case in `docs/verification/telemetry-edge-cases.md` |
| A setting in `src/config/config.ts` or a `compose.yaml` | `.env.example`, and setup in `README.md` |
| A `package.json` script, port, URL or folder | `README.md`, the root `CLAUDE.md` and that service's `CLAUDE.md` |
| A process, service, queue or data flow | `system-overview.md`, `docs/architecture/architecture.drawio`, and the flow in the root `CLAUDE.md` |
| API conventions, such as error shape or versioning | `.claude/skills/rest-api-design/SKILL.md` |

In this table, `src/` means `services/backend/app/src/`.

Also check:

- **Repeated facts.** The position flow, commands and limits appear in several
  files. Search for the others with
  `grep -rn --include='*.md' --exclude-dir=node_modules "<term>" CLAUDE.md README.md services docs`
  and make them agree.
- **Things now built.** Look for "not built", "planned", "no login yet" and
  "Limits for now" entries that the change makes false.
- **Ticks.** In `telemetry-edge-cases.md`, a tick means an automated test exists.
  Tick a case only when you can name its test file.
- **Links.** Every relative link in a changed doc must resolve.
- **The development plan PDF** says what was intended. If the code disagrees with
  it, report the conflict under **Needs a decision**.

## 3. Report

Write the report before you edit anything. Leave out empty sections.

```markdown
## Docs sync: <base>..working tree, <N> code files, <M> docs touched

### Out of date
- `docs/specs/001-gps-ingestion.md`, **API answers**. `telemetry.controller.ts`
  now returns 429 when it is busy, and the table does not list it.

### Missing
- `.env.example`. `config.ts` now requires `EXAMPLE_SETTING`.

### Needs a decision
- Spec 004 says X, and the code now does Y.

### Checked, no change needed
- `README.md`. It names `config.ts`, but the change only renamed a local variable.
```

Each finding names the doc and section, the code that proves it, and what is
wrong. If nothing is out of date, say so in one line and list what you checked.

## 4. Fix

Edit the docs for everything under **Out of date** and **Missing**. Leave
**Needs a decision** alone.

- Match the page around you: its section order, tables and plain, present-tense
  style. Say what the code does, not what changed.
- Keep each fact in one place and link to it. Put service-specific instructions
  in that service's `CLAUDE.md`, not the root one.
- Copy every name, status, field and path from the code, never from memory.
- Do not add Status, Recorded or Updated lines to ADRs. Specs do have a status line.
- For diagrams, edit `architecture.drawio` with the `drawio:drawio` skill, then
  export it again to `architecture.drawio.png`. If you cannot export it, say the
  PNG is out of date.

Finish with the files you edited and anything left under **Needs a decision**.
Do not commit unless the user asks.
