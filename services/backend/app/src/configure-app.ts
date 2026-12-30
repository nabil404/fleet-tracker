import { RequestMethod, VersioningType, type INestApplication } from '@nestjs/common';
import { WsAdapter } from '@nestjs/platform-ws';

/** Settings that the running API and its tests share. */
export function configureApp(app: INestApplication): void {
  app.useWebSocketAdapter(new WsAdapter(app));
  // Traccar calls /telemetry, so that path stays outside /api/v1.
  app.setGlobalPrefix('api', { exclude: [{ path: 'telemetry', method: RequestMethod.POST }] });
  app.enableVersioning({ type: VersioningType.URI, defaultVersion: '1' });
}
