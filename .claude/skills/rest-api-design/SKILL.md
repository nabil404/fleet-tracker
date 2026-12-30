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

- **What exists:** one REST route, `POST /telemetry`, which only Traccar calls.
  The REST API for the web and driver apps is not built yet.
- **`POST /telemetry` is fixed.** Traccar is configured to call that path, so do
  not rename, pluralise or version it. Its status codes decide whether Traccar
  sends a report again; `docs/specs/001-gps-ingestion.md` has the rules.
- **Versioning:** routes are served at `/api/v1/...` by default, through Nest URI
  versioning in `services/backend/app/src/configure-app.ts`. Write
  `@Controller('vehicles')`, without the prefix or version.
  - **Additive changes stay in v1:** a new route, a new optional request field or a
    new response field.
  - **A breaking change versions one route, not the API.** Add a `@Version('2')`
    handler beside the old one, which keeps serving v1.
  - **A path that an outside system fixes** uses `VERSION_NEUTRAL` and an `exclude`
    entry in `configureApp`, as `POST /telemetry` does.
- **OpenAPI:** `docs/contracts/openapi.yaml` is written by hand, in OpenAPI 3.1.
  Swagger is not installed. Update the file in the same change as the route.
- **Validation:** Zod, at the edge of the system. An invalid payload gets a 400,
  not a 422.
- **Errors:** every new route returns the `{ error: { code, message, params } }`
  envelope, with a `fields` map for validation failures. Read **Error Response** in
  [Response Formats](references/response-formats.md) before you write one.
- **Authentication:** `POST /telemetry` checks `X-Ingest-Secret` in
  `IngestSecretGuard`. There is no user login yet. Better Auth is planned, with
  the roles in `docs/specs/004-rbac-tenancy.md`.
- **Company data:** every business table has a `company_id`. Once login exists,
  take the company from the session, never from the request.
- **Live positions** go over the `/realtime` WebSocket, not REST. Its messages are
  in `packages/types/realtime.d.ts`.
