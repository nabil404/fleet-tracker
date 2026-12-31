# Telemetry edge cases

Use this checklist when you change ingestion, catch-up or the live map. The rules are in [GPS ingestion](../specs/001-gps-ingestion.md).

A ticked case has an automated test. An open case has none, so test it by hand or add a test. File names are relative to `services/backend/app`.

Run the tests from the repository root. `pnpm test:int` deletes everything in the `tracker_test` database.

```bash
pnpm test
```

```bash
pnpm test:int
```

## GPS drift

- [x] Accuracy 0 is saved as unknown. `src/modules/sources/adapters/__test__/traccar-payload.spec.ts`
- [ ] A parked vehicle reports small movements. Today they are all saved and shown.
- [ ] One position is far away from its neighbours. Today it is saved and shown, whatever its accuracy.

## Tunnels and lost connections

- [x] A report without a new GPS fix, marked `outdated`, keeps its ignition and battery level but not the repeated place. `src/modules/sources/adapters/__test__/traccar-payload.spec.ts`
- [x] That report is saved and does not move the vehicle. `test/integration/modules/telemetry/telemetry-store.int-spec.ts`
- [x] That report is not published. `test/integration/modules/telemetry/telemetry-processor.int-spec.ts`
- [x] Catch-up recovers that report once. `test/integration/modules/catchup/catchup.int-spec.ts`
- [ ] A vehicle has had no GPS fix for longer than catch-up looks back. Reports missed in an outage are lost.
- [x] Late positions join the history and do not move the vehicle back. `test/integration/modules/telemetry/telemetry-store.int-spec.ts`
- [x] A late position is not published. `test/integration/modules/telemetry/telemetry-processor.int-spec.ts`
- [x] 20 positions saved at once in mixed order end on the newest. `test/integration/modules/telemetry/telemetry-store.int-spec.ts`
- [ ] A phone loses its network for 10 minutes, then sends its buffered positions. The route has no gap.

## Clock skew

- [x] A position exactly 5 minutes ahead is accepted. `src/modules/sources/adapters/__test__/traccar-payload.spec.ts`
- [x] A position more than 5 minutes ahead is refused. `src/modules/sources/adapters/__test__/traccar-payload.spec.ts`
- [x] A position 10 minutes ahead is still refused after its GPS time has passed. `src/modules/sources/adapters/__test__/traccar-payload.spec.ts`
- [x] Catch-up does not queue that position. `src/modules/sources/adapters/__test__/traccar.adapter.spec.ts`
- [ ] A clock is up to 5 minutes fast and then corrects itself. Correct positions do not move the vehicle until their time passes the wrong one.
- [ ] A clock is slow. Positions are saved in the past, and may fall in another vehicle's assignment.

## Duplicates and retries

- [x] The same position sent twice is saved once. `test/integration/modules/telemetry/telemetry-store.int-spec.ts`
- [x] A job that is retried after saving publishes again. `test/integration/modules/telemetry/telemetry-processor.int-spec.ts`
- [x] A position and a report without a location have the same time. Both are saved. `test/integration/modules/telemetry/telemetry-store.int-spec.ts`
- [ ] Two different places arrive with the same tracker and GPS time. The first one saved wins.

## Outages

- [x] A refused position gets a 202 and is not queued, so Traccar does not resend it. `test/integration/modules/sources/ingest.int-spec.ts`
- [x] The API answers 503 within 2 seconds when Redis is down. `test/integration/modules/sources/ingest.int-spec.ts`
- [x] Catch-up queues only missing positions, and nothing on a second run. `test/integration/modules/catchup/catchup.int-spec.ts`
- [x] Catch-up continues when one tracker fails. `test/integration/modules/catchup/catchup.int-spec.ts`
- [x] When Redis drops, live map connections close so that pages reconnect. `test/integration/modules/realtime/realtime-gateway.int-spec.ts`
- [ ] The backend is down for 10 minutes. Every missed position is recovered from Traccar.

## Missing values and ownership

- [x] Missing ignition is saved as unknown, and `false` stays `false`. `src/modules/sources/adapters/__test__/traccar-payload.spec.ts`
- [x] A missing battery level, or one outside 0 to 100, is saved as unknown. `src/modules/sources/adapters/__test__/traccar-payload.spec.ts`
- [ ] A missing speed is saved as 0, not as unknown.
- [x] A position uses the assignment that applied at its GPS time. `test/integration/modules/telemetry/telemetry-store.int-spec.ts`
- [x] A tracker moves to another company. Each company sees only the reports from its own time. `test/integration/modules/telemetry/telemetry-store.int-spec.ts`
- [x] Catch-up still finds the saved reports of a tracker that has moved to another company. `test/integration/modules/telemetry/telemetry-store.int-spec.ts`
- [x] The live map never shows another company's vehicle. `test/integration/modules/realtime/realtime-gateway.int-spec.ts`
- [x] A live map connection closes when the session ends or the person leaves the company. `test/integration/modules/realtime/realtime-gateway.int-spec.ts`
- [x] A position from an unknown tracker is skipped and the queue continues. `test/integration/modules/telemetry/telemetry-processor.int-spec.ts`
- [x] A tracker on no vehicle keeps its last signal, and nothing is saved in the history. `test/integration/modules/telemetry/telemetry-store.int-spec.ts`
- [x] A tracker's number is renewed while a report under the old one is being saved. The new number still waits for its first signal. `test/integration/modules/telemetry/telemetry-store.int-spec.ts`
- [x] A removed tracker keeps sending. Its reports are skipped, and the past ones stay. `test/integration/modules/trackers/trackers.int-spec.ts`
