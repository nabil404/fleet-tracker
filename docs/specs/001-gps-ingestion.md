# 001: GPS ingestion

Status: built

This spec covers a report from the moment Traccar forwards it until the worker saves and publishes it. A report usually has a position. Without a GPS fix it has only values such as ignition and battery level.

## Packet format

Phones and trackers talk to the GPS gateway, which runs Traccar, not to the backend. Traccar forwards each position as JSON to `POST /api/v1/telemetry`, with the shared secret in the `X-Ingest-Secret` header. There is no MQTT input.

The payload is defined by `traccarPayloadSchema` in `services/backend/app/src/modules/sources/adapters/traccar-payload.ts`. Its published form is `TraccarPayload` in [openapi.json](../contracts/openapi.json), which is generated from the code. The API drops fields that are not in the schema.

The API converts the payload to our own format, `TrackerTelemetry`, before it queues the report. Catch-up converts what it reads from Traccar in the same way. The queue and the worker know only `TrackerTelemetry`, so another source needs only its own adapter. See [ADR-002](../architecture/adrs/ADR-002-source-adapters.md).

| Traccar field | Saved as | Rule |
| --- | --- | --- |
| `device.uniqueId` | `tracker_id` | Must match a registered tracker |
| `position.fixTime` | `recorded_at` | GPS time, not arrival time |
| `position.deviceTime` | `recorded_at` | Used instead of `fixTime` when there is no GPS fix |
| `position.outdated` | Not saved | `true` means no GPS fix. Location, speed, course, altitude and accuracy become NULL, because Traccar repeats the old values. |
| `position.serverTime` | Not saved | When Traccar received the position. Used to detect a wrong device clock. |
| `position.latitude`, `position.longitude` | `location` | `x` is longitude and `y` is latitude |
| `position.speed` | `speed_kmh` | Knots multiplied by 1.852. A missing speed becomes 0. |
| `position.course` | `course` | Missing becomes NULL |
| `position.altitude` | `altitude_m` | Missing becomes NULL |
| `position.accuracy` | `accuracy_m` | Missing or 0 becomes NULL, because Traccar fills in 0 |
| `position.attributes.ignition` | `ignition` | Missing becomes NULL, shown as "Not available" |
| `position.attributes.batteryLevel` | `battery_percent` | Missing, or outside 0 to 100, becomes NULL |

The adapter also sets `source` to `traccar`. It is a label for tracing problems; nothing after the queue depends on it.

## API answers

| Status | Meaning |
| --- | --- |
| 202 | The report is queued, or refused by the rule below. Sending it again would not help. |
| 400 | The payload is invalid. The body lists the invalid fields. |
| 401 | The secret is missing or wrong |
| 503 | Redis did not accept the report. The API gives up after 1.5 seconds. |

Error bodies have the format in [openapi.json](../contracts/openapi.json). Traccar uses only the status.

An error answer makes Traccar send the position again, because `FORWARD_RETRY_ENABLE` is on.

## Refused and skipped reports

The API logs a warning, answers 202 and queues nothing when the report's time is more than 5 minutes ahead of `serverTime`, or of the backend's clock. Comparing with `serverTime` keeps the answer the same when catch-up or a retry sees the report later. If `serverTime` is missing, only the backend's clock counts.

Catch-up leaves out the same reports, without a warning.

The worker logs a warning and finishes the job when the tracker is not registered or was removed.

When the tracker was on no vehicle at the time of the report, the worker keeps only the tracker's last signal: the time, the location and the battery level, in `trackers`. Nothing goes into `telemetry`. This is how the app sees the first signal of a new phone before it is on a vehicle.

A job that fails for another reason, such as a lost database connection, gets 5 attempts in total. The wait starts at 1 second and doubles each time.

## Deduplication

A report is unique by tracker, time, and whether it has a location. The unique index `telemetry_tracker_recorded_at` enforces it, so any job can safely run twice. A report without a location therefore cannot block a position from the same moment.

A duplicate that is still the vehicle's newest position is published again. An earlier attempt may have saved it without publishing it.

## Reports without a location

The worker saves them but publishes nothing, and `vehicle_latest_positions` does not change. The vehicle stays at its last known place on the map.

## Late positions

A late position joins the history. `vehicle_latest_positions` changes only for a newer GPS time, so the vehicle does not move back on the map. There is no age limit on positions that Traccar forwards.

The vehicle and the company come from the assignment that applied at the GPS time, not the current one.

## Offline buffering and catch-up

Positions can wait in three places:

| Failure | Where positions wait | How they arrive |
| --- | --- | --- |
| The phone has no network | The phone app, if its buffering is on | The app sends them to Traccar later |
| The API or Redis is down | Traccar's database | Traccar's retries, then catch-up |
| The worker or `postgres` is down | The `telemetry` queue, until its attempts run out | The worker, then catch-up |

Catch-up asks Traccar's API for positions and queues the ones that are not saved:

| Run | Looks back |
| --- | --- |
| Every minute | 15 minutes |
| Every hour, and when the worker starts | 24 hours |

Catch-up needs `TRACCAR_TOKEN`. It covers only trackers that are assigned at the time of the run. It asks for one hour at a time and gives up on a request after 10 seconds. If one tracker fails, it continues with the others.

## Trackers

- The API makes each tracker's number, which is its `unique_id`, and adds it to Traccar before anyone sees it. Traccar keeps refusing a number that a phone used before it was added.
- A renewed number is a new device in Traccar. The old device stays there, but reports with its number are skipped from that moment.
- The API works out a tracker's status when it is asked. `offline` means that the last report is more than 15 minutes old. A parked phone reports every 5 minutes.
- A vehicle gets only the reports from after the tracker was linked to it. A parked vehicle can therefore take 5 minutes to appear on the map.

## Known limits

- Reports that were missed under an old number are not recovered after a renewal, because catch-up asks for the new number.
- Traccar searches its history by the last GPS time. Catch-up misses a report without a location when the last GPS fix is older than the time it looks back.
- Battery level is saved but not shown on the map.
- An outage longer than 24 hours leaves a gap in the history.
- A missing speed looks the same as a stopped vehicle.
- Accuracy is saved but nothing filters on it, so GPS drift reaches the map.

The cases to test are in [telemetry edge cases](../verification/telemetry-edge-cases.md).
