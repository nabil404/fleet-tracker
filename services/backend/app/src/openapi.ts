import type { INestApplication } from '@nestjs/common';
import { DocumentBuilder, SwaggerModule, type OpenAPIObject } from '@nestjs/swagger';
import { AuthService } from '@thallesp/nestjs-better-auth';
import type { Auth } from './modules/auth/auth.config';

/** Names the X-Ingest-Secret header in the document. */
export const INGEST_SECRET_SCHEME = 'ingestSecret';

/** Names the session cookie in the document. */
export const SESSION_SCHEME = 'session';

type Operation = NonNullable<OpenAPIObject['paths'][string]['get']>;

const PATH = 'api/docs';

const REALTIME_NOTE =
  'The /realtime WebSocket is not covered here. Its messages are in packages/types/realtime.d.ts.';

/** Describes every route from its decorators and Zod schemas. */
export function createOpenApiDocument(app: INestApplication): OpenAPIObject {
  const info = new DocumentBuilder()
    .setOpenAPIVersion('3.1.0')
    .setTitle('Tracker API')
    .setDescription(
      [
        REALTIME_NOTE,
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

/**
 * Adds the routes of Better Auth, which have no controllers. Only the page has them:
 * docs/contracts/openapi.json describes our own routes.
 */
export async function withAuthRoutes(
  document: OpenAPIObject,
  auth: Pick<Auth, 'api'>,
): Promise<OpenAPIObject> {
  // Both have a User and a Member, which are not the same.
  const { paths, components } = JSON.parse(
    JSON.stringify(await auth.api.generateOpenAPISchema()).replaceAll(
      '#/components/schemas/',
      '#/components/schemas/Auth',
    ),
  ) as OpenAPIObject;
  const authPaths = Object.entries(paths).map(([path, methods]) => [
    `/api/v1/auth${path}`,
    Object.fromEntries(
      Object.entries(methods as Record<string, Operation>).map(([method, operation]) => {
        // Better Auth says that every route needs a bearer token. This app has none.
        const { security: _, tags, ...rest } = operation;
        return [method, { ...rest, tags: tags?.map((tag) => (tag === 'Default' ? 'Auth' : tag)) }];
      }),
    ),
  ]);
  const authSchemas = Object.entries(components?.schemas ?? {}).map(([name, schema]) => [
    `Auth${name}`,
    schema,
  ]);
  return {
    ...document,
    info: {
      ...document.info,
      description: `${REALTIME_NOTE} The routes under /api/v1/auth are described by Better Auth, with its own errors instead of ours.`,
    },
    paths: { ...Object.fromEntries(authPaths), ...document.paths },
    components: {
      ...document.components,
      schemas: { ...document.components?.schemas, ...Object.fromEntries(authSchemas) },
    },
  };
}

/** Shows every route at /api/docs, and as JSON at /api/docs/openapi.json. */
export async function serveOpenApi(app: INestApplication): Promise<void> {
  const document = await withAuthRoutes(
    createOpenApiDocument(app),
    app.get<AuthService<Auth>>(AuthService),
  );
  SwaggerModule.setup(PATH, app, document, {
    jsonDocumentUrl: `${PATH}/openapi.json`,
    raw: ['json'],
  });
}
