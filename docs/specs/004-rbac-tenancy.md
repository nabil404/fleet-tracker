# 004: Roles and company separation

Status: login, roles, company separation and the management of users, trackers, vehicles, drivers and depots are built. The rules for shipments and geofences are not built, because those features do not exist yet.

How the parts fit together is in the [system overview](../architecture/system-overview.md#login-and-companies). The reasons are in [ADR-003](../architecture/adrs/ADR-003-login-and-company-separation.md).

## Joining

- Nobody can sign up or create a company themselves. The `company:create` script makes a company and its Owner.
- An admin invites a person by email on the Users page, with a name, one role and, for a manager or dispatcher, one or more depots or all of them. The link works once, for 7 days. Sending it again keeps the same link and gives it another 7 days.
- An email that belongs to someone in the company, or to an open invitation, cannot be invited again.
- The invited person chooses a name and a password and accepts the terms. If the email already has an account, they sign in first and then join.
- Single sign-on is not built.

## Signing in

| Rule | Value |
| --- | --- |
| New password | At least 12 characters, one number, one symbol, and not one of the last 10 used |
| Wrong passwords | After 5, the account locks for 15 minutes. An unknown email counts the same way, so the form does not show which accounts exist. |
| Password reset link | Works once, for 30 minutes. It unlocks the account, ends every session and forgets trusted devices. |
| New password in Settings | Needs the current password. It ends every other session and forgets trusted devices. |
| "Keep me signed in" ticked | Signed in for 30 days |
| "Keep me signed in" not ticked | Signed out after 30 minutes without activity |
| Two-step sign-in | Optional. A 6-digit code from an authenticator app, or a recovery code that works once. "Skip the code on this device" lasts 30 days. Everyone turns it on and off in Settings, with their password. Turning it off forgets trusted devices. |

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
| Transit | Edit | Edit | Edit | Empty page |
| Users | Edit, see [Users](#users) | No access | No access | Yes |

- The codes of the roles are `owner`, `admin`, `manager` and `dispatcher`.
- Nobody sees another company's data.
- Until Transit is built, a dispatcher can change nothing. Setting the usual driver of a vehicle, or marking a driver away, needs a manager or an admin.
- A dispatcher sees phone numbers, licenses and scans of papers.
- A dispatcher sees only the last 4 digits of a tracker number, because whoever has the whole number can send positions. This differs from the design. Their search matches only those digits too. Otherwise they could find the whole number, digit by digit.

### The Owner

One Fleet Admin is the Owner. The Owner has the same access as the other admins. Only the Owner may add, remove, suspend or change an admin. Nobody can do that to the Owner.

The Owner can transfer the ownership to another active admin, with their password. Wrong passwords count toward the same lock as at sign-in. The old Owner stays an admin, and only the new one can give the ownership back.

### Users

| Who acts | On a manager or dispatcher | On another admin | On the Owner | On themselves |
|---|---|---|---|---|
| Owner | Everything | Everything | | Name, phone number, transfer of the ownership |
| Fleet Admin | Everything, except making them an admin | View | View | Name, phone number |

"Everything" is edit, send a password reset, suspend, restore and remove. For an invitation it is edit, send again and cancel.

- **The email never changes,** because it is the person's login. For a wrong address, cancel the invitation or remove the person, and invite the right one.
- **Suspending** ends the person's sessions in this company until an admin restores the access. They can still sign in, and then see that they have no company to open.
- **Removing** does the same, and takes the person off the list. Their past work is kept. It can be undone, but not once the email is invited again or one of their depots is removed.
- **Cancelling an invitation** stops its link. Undo makes the same link work again.
- **A new role or depot** applies from the person's next request.
- **Every active admin gets an email** when an admin is invited, made, suspended, restored, removed or no longer one, and when the ownership moves.

### Settings

Settings is the same for every role. Each person changes only their own record there:

- **Profile:** their name, phone number and photo. The email, role and depots only show.
- **Security:** their password and two-step sign-in. Wrong passwords count toward the same lock as at sign-in.
- **Devices:** where they are signed in, by browser and system. They can sign out one device or all others. An iPad can show as a Mac, because it identifies itself as one.
- **Preferences:** the theme, which stays in that browser.

### Depots of their own

A manager or dispatcher can be set to one or more depots. They see every depot, and change only their own.

- They add vehicles and drivers only to those depots, and move them only between those.
- A tracker is in the depot of its vehicle. Every manager may change one that is on no vehicle.
- A new link between a vehicle and a driver or tracker needs both in their own depots. Ending a link needs only the record that the person changes.
- A vehicle without a depot is from before the fleet records. Only people with every depot may change it.
- A depot cannot be removed while a person or an open invitation has it. A suspended person counts, because they can return.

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
- `modules/company/own-depot.int-spec.ts`: a manager with one depot is refused on every change to the records of another one, and on links between the two. A manager with two depots can move and link between them, and is refused in a third.
- `modules/users/users.int-spec.ts`: who may do what to whom, suspending, removing and undoing, the transfer of the ownership, and the emails to the admins.
- `modules/company/` and `modules/auth/`: invitations, roles, sign-in, lockout, reset, idle sessions and two-step sign-in.
- `modules/me/me.int-spec.ts`: each role changes only itself, and never its role, depots or email. Nobody sees or ends another person's sessions, and no session token is in an answer.

Test each new route with an ID from the other company.
