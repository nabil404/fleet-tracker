---
name: rest-api-design
description: >
  Use when creating, changing or reviewing REST endpoints in this repo, including
  resource names, HTTP methods, status codes, error bodies, pagination,
  versioning and the OpenAPI contract.
---

# REST API Design

## Table of Contents

- [Overview](#overview)
- [When to Use](#when-to-use)
- [Quick Start](#quick-start)
- [Reference Guides](#reference-guides)
- [Best Practices](#best-practices)
- [This repo](#this-repo)

## Overview

Design REST APIs that are intuitive, consistent, and follow industry best practices for resource-oriented architecture.

## When to Use

- Designing new RESTful APIs
- Creating endpoint structures
- Defining request/response formats
- Implementing API versioning
- Documenting API specifications
- Refactoring existing APIs

## Quick Start

Minimal working example:

```
✅ Good Resource Names (Nouns, Plural)
GET    /api/users
GET    /api/users/123
GET    /api/users/123/orders
POST   /api/products
DELETE /api/products/456

❌ Bad Resource Names (Verbs, Inconsistent)
GET    /api/getUsers
POST   /api/createProduct
GET    /api/user/123  (inconsistent singular/plural)
```

## Reference Guides

Detailed implementations in the `references/` directory:

| Guide                                                        | Contents                                                                            |
| ------------------------------------------------------------ | ----------------------------------------------------------------------------------- |
| [Resource Naming](references/resource-naming.md)             | Resource Naming, HTTP Methods & Operations                                          |
| [Request Examples](references/request-examples.md)           | Request Examples                                                                    |
| [Query Parameters](references/query-parameters.md)           | Query Parameters                                                                    |
| [Response Formats](references/response-formats.md)           | Response Formats                                                                    |
| [HTTP Status Codes](references/http-status-codes.md)         | HTTP Status Codes, API Versioning, Authentication & Security, Rate Limiting Headers |
| [OpenAPI Documentation](references/openapi-documentation.md) | Generic OpenAPI example. For this repo, see "This repo" below                       |

## Best Practices

### ✅ DO

- Use nouns for resources, not verbs
- Use plural names for collections
- Be consistent with naming conventions
- Return appropriate HTTP status codes
- Include pagination for collections
- Provide filtering and sorting options
- Version your API (see "This repo" below)
- Document thoroughly with OpenAPI
- Use HTTPS
- Implement rate limiting
- Provide clear error messages
- Use ISO 8601 for dates

### ❌ DON'T

- Use verbs in endpoint names
- Return 200 for errors
- Expose internal IDs unnecessarily
- Over-nest resources (max 2 levels)
- Use inconsistent naming
- Forget authentication
- Return sensitive data
- Break backward compatibility without versioning

## This repo

These facts override the generic guidance above and in `references/`.

- **What exists:** `POST /api/v1/telemetry`, which only Traccar calls, Better Auth at
  `/api/v1/auth`, `/me`, `/session/activity`, `/invitations/:token`, `/users`, `/trackers`,
  `/vehicles`, `/drivers` and `/depots`. Routes for shipments are not built yet.
- **Traccar calls `POST /api/v1/telemetry`.** The path is also in `FORWARD_URL` in
  `services/gps-gateway/compose.yaml`, so change the two together. Its status codes decide whether Traccar
  sends a report again; `docs/specs/001-gps-ingestion.md` has the rules.
- **Versioning:** routes are served at `/api/v1/...` by default, through Nest URI
  versioning in `services/backend/app/src/configure-app.ts`. Write
  `@Controller('vehicles')`, without the prefix or version.
  - **Additive changes stay in v1:** a new route, a new optional request field or a
    new response field.
  - **A breaking change versions one route, not the API.** Add a `@Version('2')`
    handler beside the old one, which keeps serving v1.
  - **A path that an outside system fixes**, such as a webhook, uses
    `VERSION_NEUTRAL` and an `exclude` entry for the prefix in `configureApp`.
- **OpenAPI:** generated from the controllers and Zod schemas. Never edit
  `docs/contracts/openapi.json` by hand. For each new route:
  1. Add `@ApiTags` to the controller and `@ApiOperation({ summary })` to the handler.
  2. Pass the Zod schemas to `@Body({ schema })`, `@Query({ schema })` and
     `@ApiResponse({ status, description, standardSchema })`. Name each one with
     `.meta({ id })`, and use `.describe()` where a name is not enough.
  3. Add `@ApiErrorResponse(status, description)` for each error the handler returns.
  4. Run `pnpm --filter backend openapi:generate` and review the diff.
- **Lists:** every list comes in pages, with `?page=2&limit=20`. See the top of
  [Response Formats](references/response-formats.md).
- **Validation:** Zod, at the edge of the system. An invalid payload gets a 400,
  not a 422. `@Body({ schema })` alone only documents, because no global validation
  pipe is set up, so the route must also
  call `parseInput(schema, body)`, for `@Query` too.
- **Files:** `PUT` one file as multipart to its own route, such as
  `/drivers/:id/photo`, with `@TakesOneFile()` and `@FileBytes()`.
- **Errors:** every new route returns the `{ error: { code, message, params } }`
  envelope, with a `fields` map for validation failures. Read **Error Response** in
  [Response Formats](references/response-formats.md) before you write one.
- **Authentication:** `POST /api/v1/telemetry` checks `X-Ingest-Secret` in
  `IngestSecretGuard`. Every other route needs a session, which the global
  `SessionGuard` checks. `@AllowAnonymous()` opens a route. The roles are in
  `docs/specs/004-rbac-tenancy.md`.
- **Company data:** add `CompanyGuard`, limit roles with `@AllowRoles`, take the company from `@CurrentCompany()`,
  never from the request, and query inside `withCompany()`.
- **Live positions** go over the `/realtime` WebSocket, not REST. Its messages are
  in `packages/types/realtime.d.ts`.
