import { VersioningType, type INestApplication, type NestApplicationOptions } from '@nestjs/common';
import { WsAdapter } from '@nestjs/platform-ws';

/** Better Auth reads the raw body, so AuthModule adds the JSON parser itself. */
export const APP_OPTIONS = { bodyParser: false } satisfies NestApplicationOptions;

/** Settings that the running API and its tests share. */
export function configureApp(app: INestApplication): void {
  app.useWebSocketAdapter(new WsAdapter(app));
  app.setGlobalPrefix('api');
  app.enableVersioning({ type: VersioningType.URI, defaultVersion: '1' });
}
