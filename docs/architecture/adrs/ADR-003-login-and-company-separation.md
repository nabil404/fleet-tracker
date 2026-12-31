# ADR-003: Better Auth and row-level security

## Context

Several companies share one database and one live map. A person must see only their own company's vehicles. One forgotten filter in one query would be enough to break that.

The API needs login, invitations, password reset and two-step sign-in. The worker has no logged-in user: a report names a tracker, not a company.

## Decision

Use Better Auth inside the API, with its organization plugin. A company is an organization. The session holds the company, and the client never sends it.

Separate companies twice. Queries filter by company, and PostgreSQL row-level security refuses the rest. `withCompany()` sets the company for one transaction, and each policy compares `company_id` with it. With no company set, the tables look empty.

Check membership on every request, not only at sign-in. Otherwise a removed person would keep access until their session ends.

The worker finds a report's company through three `SECURITY DEFINER` functions. They return identifiers only. After that it uses `withCompany()` like the API.

## Options considered

| Option | Trade-off |
| --- | --- |
| Better Auth in the API (chosen) | People and companies stay in our database, next to the data they protect. We must follow its security updates. |
| A hosted login service | Less to maintain, but it costs money for each user and keeps the accounts elsewhere. |
| Filter by company in queries only | Simple, but one missed filter leaks another company's data. |
| Filter and row-level security (chosen) | Every business query runs in a transaction, and tests need care, because a wrong company shows no rows instead of an error. |
| A database for each company | The strongest separation, but every migration and connection pool multiplies. |
| Let the worker skip row-level security | No lookup functions, but a bug in the worker could write to the wrong company. |

## Consequences

- A new business table needs a `company_id`, a policy and `FORCE ROW LEVEL SECURITY`. A test fails without them.
- The login tables have no policies, because they are read before the company is known. Code that lists members or invitations must filter by company itself.
- The policies also bind `app_owner`. A migration that changes rows must set the company first.
- Better Auth answers for itself, so its errors need converting to our error body. Two of them, the origin check and the rate limit, cannot be converted.
- Its versions are pinned, because our rules depend on how its hooks behave.
- Sign-in attempts are counted for each email, so anyone can lock an account for 15 minutes. A password reset unlocks it.
- The live map checks its connections once a minute, so access there can end up to a minute late.
