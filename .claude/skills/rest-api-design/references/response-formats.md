# Response Formats

The shapes in the next two sections are generic examples. This repo returns one
resource as the plain object, without `data` or `meta`. A list is always a page:

```json
{ "data": [], "pagination": { "page": 1, "limit": 20, "total": 0 } }
```

The type is `Page` in `@tracker/types/pagination`. Build the schemas with `pageQuery` and
`pageSchema` from `src/common/pagination/pagination.ts`. `limit` is 20 by default and at
most 100. Order by something unique last, such as the ID, or rows can repeat or go
missing between pages. The browser holds only one page, so search, filters and counts
belong in the query. See `GET /trackers`.

## Success Response

```json
{
  "data": {
    "id": "123",
    "email": "user@example.com",
    "firstName": "John"
  },
  "meta": {
    "timestamp": "2025-01-15T10:30:00Z",
    "version": "1.0"
  }
}
```

## Collection Response with Pagination

```json
{
  "data": [
    { "id": "1", "name": "Product 1" },
    { "id": "2", "name": "Product 2" }
  ],
  "pagination": {
    "page": 2,
    "limit": 20,
    "total": 145,
    "totalPages": 8,
    "hasNext": true,
    "hasPrev": true
  },
  "links": {
    "self": "/api/v1/products?page=2&limit=20",
    "first": "/api/v1/products?page=1&limit=20",
    "prev": "/api/v1/products?page=1&limit=20",
    "next": "/api/v1/products?page=3&limit=20",
    "last": "/api/v1/products?page=8&limit=20"
  }
}
```

## Error Response

> **This section is this project's standard**, unlike the generic examples above.
> Every REST route follows it.

Every error response under `/api`, whatever threw it, is one envelope:

```json
{
  "error": {
    "code": "HTTP_404",
    "message": "No such vehicle",
    "params": {}
  }
}
```

- **`code`** is the machine-readable part of the contract. Renaming one is a
  breaking change. An error without its own code, such as the NestJS 404 for an
  unmatched route, gets `HTTP_<status>`, so the shape holds everywhere under
  `/api`. An unmatched path outside `/api` gets the HTML 404 page from Express.
- **`message`** is an English fallback for logs and other API clients. The
  frontend never shows it. It chooses its own text from `code` and `params`.
- **`params`** carries the values for that text: `{ "min": 12 }`, never a
  ready-made "must be at least 12 characters".
- There is no `meta` block and no `details` array.

Validation failures are a 400 and add a `fields` map. Its keys are the dotted path
of each property that failed, so the frontend can show each problem beside its input:

```json
{
  "error": {
    "code": "VALIDATION_FAILED",
    "message": "Validation failed",
    "params": {},
    "fields": {
      "items.0.quantity": [
        {
          "code": "MIN_VALUE",
          "message": "Too small: expected number to be >0",
          "params": { "min": 0 }
        }
      ]
    }
  }
}
```

A field can fail in more than one way, so the value is always an array. A problem
with the whole body rather than one property uses the key `_root`.

### Throwing one

`ErrorEnvelopeFilter` in `services/backend/app/src/common/errors/` builds the envelope
for every route, so a controller never does. The types are in `@tracker/types/errors`.

For invalid input, pass what Zod found to `ValidationFailedException`:

```ts
const parsed = createVehicleSchema.safeParse(body);
if (!parsed.success) throw new ValidationFailedException(toFieldErrors(parsed.error));
```

For other errors, throw the NestJS exception. `new NotFoundException('No such vehicle')`
becomes `HTTP_404` with that message. When the frontend must tell an error apart from
others with the same status, add a code to `ErrorCode` and `error-response.schema.ts`,
and throw `CodedException` with it.

Better Auth writes its own responses, which bypass the filter. `auth-errors.ts` in
`services/backend/app/src/modules/auth/` converts them to the same envelope. Its origin
check and rate limit answer before our code runs, so those two have no envelope. The
frontend reads them as `HTTP_<status>`.
