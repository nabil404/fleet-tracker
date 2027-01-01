# 004: Roles and company separation

Status: login, roles, company separation and the management of trackers, vehicles, drivers and depots are built. Inviting people and changing their role works with scripts, and has no screen yet. The rules for shipments and geofences are not built, because those features do not exist yet.

How the parts fit together is in the [system overview](../architecture/system-overview.md#login-and-companies). The reasons are in [ADR-003](../architecture/adrs/ADR-003-login-and-company-separation.md).

## Joining

- Nobody can sign up or create a company themselves. The `company:create` script makes a company and its Owner.
- The `company:invite` script invites a person by email, with one role and, for a manager or dispatcher, one depot or all of them. The link works once, for 7 days. A new invitation to the same address cancels the old one.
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

The roles come from the Start Here page of the design. The table is `ACCESS` in `packages/types/access.js`, which the API and the pages both use.

| Area | Owner and Fleet Admin | Transportation Manager | Dispatcher | Built |
|---|---|---|---|---|
| Live map, and the vehicles on it | View | View | View | Yes |
| Vehicles, drivers and trackers | Edit | Edit | View | Yes |
| Depots | Edit | View | View | Yes |
| Reports | Edit | Edit | No access | Empty page |
| Daily Assignment | Edit | Edit | Edit | No |
| Users | Edit | No access | No access | Scripts only |

- The codes of the roles are `owner`, `admin`, `manager` and `dispatcher`.
- Nobody sees another company's data.
- Until Daily Assignment is built, a dispatcher can change nothing. Giving a vehicle its driver, or marking a driver away, needs a manager or an admin.
- A dispatcher sees phone numbers, licenses and scans of papers.
- A dispatcher sees only the last 4 digits of a tracker number, because whoever has the whole number can send positions. This differs from the design. Their search matches only those digits too. Otherwise they could find the whole number, digit by digit.

### The Owner

One Fleet Admin is the Owner. The Owner has the same access as the other admins. Only the Owner may add, remove, suspend or change an admin. The Users page will enforce that, and will let the Owner pass the ownership on. Until then only the scripts manage people, and they never change the Owner.

### A depot of their own

A manager or dispatcher can be set to one depot. They see every depot, and change only their own.

- They add vehicles and drivers only to that depot, and cannot move one to another depot.
- A tracker is in the depot of its vehicle. Every manager may change one that is on no vehicle.
- A new link between a vehicle and a driver or tracker needs both in the own depot. Ending a link needs only the record that the person changes.
- A vehicle without a depot is from before the fleet records. Only people with every depot may change it.
- A depot cannot be removed while a person or an open invitation has it.

## Drivers

A driver is a record of the company, not a person who can sign in. The plan has no driver role, because it leaves the driver app for later. If drivers get access, decide these points first:

- How a driver's record is linked to a login.
- Whether a driver sees only the assigned vehicle and shipment.
- Whether a driver can see past trips.

## Tests

Two companies, checked in `services/backend/app/test/integration/`:

- `db/company-isolation.int-spec.ts`: company A cannot read, change or link company B's rows. It also fails when a new table has a `company_id` but no policy.
- `modules/realtime/realtime-gateway.int-spec.ts`: the live map shows only the person's own company.
- `modules/trackers/trackers.int-spec.ts`: a dispatcher is refused on every route that changes something, never gets a whole tracker number, and IDs from the other company are not found.
- `modules/vehicles/`, `modules/drivers/` and `modules/depots/`: the same for each of their routes.
- `modules/company/own-depot.int-spec.ts`: a manager with one depot is refused on every change to the records of another one, and on links between the two.
- `modules/company/` and `modules/auth/`: invitations, roles, sign-in, lockout, reset, idle sessions and two-step sign-in.

Test each new route with an ID from the other company.
