# ADR-002: One adapter for each position source

## Context

The architecture diagram shows four position sources. The phone, the simulated vehicles and the vehicle trackers all go through Traccar. Partner providers will not.

Each source has its own format. If the queue carried one source's format, a second source would not fit.

## Decision

Use ports and adapters. Each source has an adapter that converts to `TrackerTelemetry` before the queue. Nothing after the queue knows which source a report came from. Each report carries a `source` label for tracing problems, but no code after the queue may depend on it.

The format is called telemetry, not position, because a tracker also reports ignition and battery level, sometimes without a GPS fix. Such a report has no `location`.

| Part | Where |
| --- | --- |
| Interface, `TelemetrySource` | `interfaces/telemetry-source.interface.ts` |
| Shared format, `TrackerTelemetry` | `dto/tracker-telemetry.dto.ts` |
| `TraccarAdapter` | `adapters/traccar.adapter.ts` |
| `PartnerAdapter` | Not built. It will go in `adapters/`. |
| Injection token, `TELEMETRY_SOURCE` | `constants/sources.tokens.ts` |
| Service that receives and queues reports | `sources.service.ts` |
| Module that binds the token to the adapter | `sources.module.ts` |

Paths are relative to `services/backend/app/src/modules/sources`. The queue is in `src/modules/telemetry/telemetry-queue.ts`.

## Options considered

| Option | Trade-off |
| --- | --- |
| Convert before the queue (chosen) | The worker knows one format. The queue does not keep the original payload. |
| Convert in the worker, by source name | Failed jobs can be replayed after a fix, but the worker must know every source. |
| Partners imitate Traccar's payload | Nothing changes now, but partners inherit knots and other Traccar rules. |

## Consequences

- After a conversion bug, affected positions must be fetched again. Traccar keeps the originals. Catch-up queues only positions that are not saved, from the last 24 hours.
- An adapter refuses bad positions itself, because each source marks them differently.
- `TelemetrySource` has three methods: `parse` for reports a source pushes, `history` for catch-up, and `register` to add a tracker. It is based on Traccar alone. A partner that only pushes, or must be polled, may change it.
- The token binds one adapter. That is enough while Traccar is the only source.

## Before the first partner

- Replace the single `TELEMETRY_SOURCE` with a list, because sources run side by side.
- Decide how the API knows which source pushed a report, such as a route and secret for each source. Today `POST /api/v1/telemetry` has one secret and passes every report to the one adapter.
- Add the partner to the `source_name` enum in `src/db/schema.ts`, with a migration, and to the `SourceName` type. Run the migration before the adapter goes live, or its reports cannot be saved.
- Record the source of each tracker. Saved reports have a `source`, but trackers do not. Catch-up asks Traccar about every assigned tracker today, which is wrong for a partner's trackers.
- Decide what happens when two sources use the same device identifier. `trackers.unique_id` is unique across all sources.
