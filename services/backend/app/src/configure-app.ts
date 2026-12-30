import { VersioningType, type INestApplication } from '@nestjs/common';
import { WsAdapter } from '@nestjs/platform-ws';

/** Settings that the running API and its tests share. */
export function configureApp(app: INestApplication): void {
  app.useWebSocketAdapter(new WsAdapter(app));
  app.setGlobalPrefix('api');
  app.enableVersioning({ type: VersioningType.URI, defaultVersion: '1' });
}
