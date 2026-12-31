# ADR-004: The S3 API for files

## Context

Drivers have photos, and vehicle papers have scans. They need object storage. Cloudflare R2 is the first choice, but the code must not depend on it. Where the data may be kept is also still open: it may have to stay in Bangladesh.

The files are personal, so only the right company and roles may open them.

## Decision

Use the S3 API, which R2, AWS S3, RustFS and most other storage services offer. `StorageService` is the only code that calls it. Nest injects it, and the `STORAGE_*` settings choose the service. The database holds no address, bucket or vendor name.

Send every upload and download through our API. The bucket is private, and no browser talks to it.

## Options considered

| Option | Trade-off |
| --- | --- |
| One service that uses the S3 API (chosen) | Changing the vendor changes settings only. A vendor without this API needs `storage.service.ts` rewritten. |
| An interface with an adapter for each vendor, as in ADR-002 | Fits sources, which all differ. Here one adapter would serve every vendor, so the layer adds nothing. |
| Files through our API (chosen) | The API checks the real content, removes the place a photo was taken, and checks access on every download. File traffic uses our server. |
| Signed links between the browser and the storage | No file traffic on our server, but it needs CORS rules, a confirmation after each upload, and trust in a file that nobody checked. |

## Consequences

- Development and the integration tests use a local RustFS container. MinIO is not used, because its open-source version is archived.
- To change the vendor, copy the objects under the same keys, `<company id>/<file id>`, and change the settings.
- An upload is held in memory, so the limit is 10 MB. Larger files, such as videos, would need signed links.
- Only the cleanup job deletes files, once nothing refers to them. A replaced photo or scan stays in the storage for an hour or two.
