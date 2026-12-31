import type { INestApplication } from '@nestjs/common';
import { DocumentBuilder, SwaggerModule, type OpenAPIObject } from '@nestjs/swagger';

/** Names the X-Ingest-Secret header in the document. */
export const INGEST_SECRET_SCHEME = 'ingestSecret';

/** Names the session cookie in the document. */
export const SESSION_SCHEME = 'session';

const PATH = 'api/docs';

/** Describes every route from its decorators and Zod schemas. */
export function createOpenApiDocument(app: INestApplication): OpenAPIObject {
  const info = new DocumentBuilder()
    .setOpenAPIVersion('3.1.0')
    .setTitle('Tracker API')
    .setDescription(
      [
        'The /realtime WebSocket is not covered here. Its messages are in packages/types/realtime.d.ts.',
        'Neither are the Better Auth routes under /api/v1/auth, such as sign-in and password reset.',
      ].join(' '),
    )
    .setVersion('0.0.1')
    .addServer('/', 'Development. Never expose this port outside the Mac.')
    .addApiKey({ type: 'apiKey', in: 'header', name: 'X-Ingest-Secret' }, INGEST_SECRET_SCHEME)
    .addCookieAuth('better-auth.session_token', { type: 'apiKey' }, SESSION_SCHEME)
    .build();
  return SwaggerModule.createDocument(app, info);
}

/** Shows the document at /api/docs, and as JSON at /api/docs/openapi.json. */
export function serveOpenApi(app: INestApplication): void {
  SwaggerModule.setup(PATH, app, () => createOpenApiDocument(app), {
    jsonDocumentUrl: `${PATH}/openapi.json`,
    raw: ['json'],
  });
}
