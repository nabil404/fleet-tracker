# 004: Roles and company separation

Status: login, roles, company separation and the management of trackers, vehicles, drivers and depots are built. Vehicles, drivers and depots have an API and no screens yet. The rules for shipments and geofences are not built, because those features do not exist yet.

How the parts fit together is in the [system overview](../architecture/system-overview.md#login-and-companies). The reasons are in [ADR-003](../architecture/adrs/ADR-003-login-and-company-separation.md).

## Joining

- Nobody can sign up or create a company themselves. The `company:create` script makes a company and its first owner.
- An owner invites a person by email, with one role. The link works once, for 7 days. A new invitation to the same address cancels the old one.
- The invited person chooses a name and a password and accepts the terms. If the email already has an account, they sign in first and then join.
- Single sign-on is not built.

## Signing in

| Rule | Value |
| --- | --- |
| New password | At least 12 characters, one number, one symbol, and not one of the last 10 used |
| Wrong passwords | After 5, the account locks for 15 minutes. An unknown email counts the same way, so the form does not show which accounts exist. |
| Password reset link | Works once, for 30 minutes. It unlocks the account, ends every session and forgets trusted devices. |
| "Keep me signed in" ticked | Signed in for 30 days |
| "Keep me signed in" not ticked | Signed out after 30 minutes without activity |
| Two-step sign-in | Optional. A 6-digit code from an authenticator app, or a recovery code that works once. "Skip the code on this device" lasts 30 days. |

## Companies

- Signing in opens the company the person joined first. There is no way to switch.
- Every request and every live map connection checks that the person is still a member, so removing someone takes effect at once on REST and within a minute on the map.
- Row-level security protects every table with company data, such as vehicles, drivers and positions, even when a query forgets the company.
- When a tracker moves to another company, the new company cannot see the old history.
- A cargo owner will need no login. A random tracking link will show one shipment and expire after delivery. This is not built.

## Access rules

"Decided" rules come from the development plan or were confirmed later. "Proposed" rules are still to confirm.

A viewer cannot see trackers at all, because a tracker number works like a key: whoever has it can send positions. A viewer cannot see drivers either, because their records are personal. On a vehicle, a viewer sees the driver's name and photo, without the phone number.

| Action | Owner | Dispatcher | Viewer | Basis | Built |
|---|---|---|---|---|---|
| See the company's vehicles and live map | Yes | Yes | Yes | Proposed | Yes |
| Invite users and change roles | Yes | No | No | Proposed | API only |
| See another company's data | No | No | No | Decided | Yes |
| Create a shipment | Yes | Yes | No | Viewer decided, others proposed | No |
| See and manage trackers, and link them to vehicles | Yes | Yes | No | Decided | API only |
| See a vehicle's status, dates of its papers, maintenance and drivers' names | Yes | Yes | Yes | Decided | API only |
| Open scans of papers, and see phone and tracker numbers | Yes | Yes | No | Decided | API only |
| Manage vehicles, their papers, drivers and maintenance | Yes | Yes | No | Decided | API only |
| See and manage drivers | Yes | Yes | No | Decided | API only |
| See depots, and how many vehicles and drivers each has | Yes | Yes | Yes | Proposed | API only |
| Add, change, remove and restore depots | Yes | Yes | No | Proposed | API only |
| Manage geofences | Yes | Yes | No | Proposed | No |

## Drivers

A driver is a record of the company, not a person who can sign in. The plan has no driver role, because it leaves the driver app for later. If drivers get access, decide these points first:

- How a driver's record is linked to a login.
- Whether a driver sees only the assigned vehicle and shipment.
- Whether a driver can see past trips.

## Tests

Two companies, checked in `services/backend/app/test/integration/`:

- `db/company-isolation.int-spec.ts`: company A cannot read, change or link company B's rows. It also fails when a new table has a `company_id` but no policy.
- `modules/realtime/realtime-gateway.int-spec.ts`: the live map shows only the person's own company.
- `modules/trackers/trackers.int-spec.ts`: a viewer is refused on every tracker route, and IDs from the other company are not found.
- `modules/vehicles/`, `modules/drivers/` and `modules/depots/`: the same for each of their routes. A viewer's answers hold no phone or tracker number.
- `modules/company/` and `modules/auth/`: invitations, sign-in, lockout, reset, idle sessions and two-step sign-in.

Test each new route with an ID from the other company.
