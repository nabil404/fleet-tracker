# 004: Roles and company separation

Status: draft. Milestone 3 adds login, roles and row-level security.

## Today

- There is no login. The live map serves only `DEMO_COMPANY_ID`.
- The API listens only on `127.0.0.1`.
- Every table has a `company_id`, and Redis channels are separate for each company.
- The app connects as `app_user`, which owns no tables and cannot bypass row-level security. No row-level security policies exist yet.

## Decided in the development plan

- Better Auth, with its organization plugin, handles login and companies.
- The roles are owner, dispatcher and viewer.
- Users cannot create companies themselves. Login sets the active company.
- Row-level security protects vehicles, trackers and positions.
- Every live map connection checks the session and the company.
- A viewer cannot create a shipment.
- A cargo owner needs no login. A random tracking link shows one shipment and expires after delivery.
- When a tracker moves to another company, the new company cannot see the old history.

## Access rules

Only the rules marked "Decided" come from the plan. The rest are proposals to confirm.

| Action | Owner | Dispatcher | Viewer | Basis |
|---|---|---|---|---|
| See the company's vehicles and live map | Yes | Yes | Yes | Proposed |
| Create a shipment | Yes | Yes | No | Viewer decided, others proposed |
| Manage vehicles and tracker assignments | Yes | Yes | No | Proposed |
| Manage geofences | Yes | Yes | No | Proposed |
| Invite users and change roles | Yes | No | No | Proposed |
| See another company's data | No | No | No | Decided |

## Drivers

The plan has no driver role, because it leaves the driver app for later. If drivers get access, decide these points first:

- Whether a driver is a user with a role, or a person linked to a vehicle.
- Whether a driver sees only the assigned vehicle and shipment.
- Whether a driver can see past trips.

## Done when

Tests with two companies show that company A cannot read company B's data through the API, the live map or a guessed ID.
