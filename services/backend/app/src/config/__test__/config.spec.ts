import { loadConfig } from '../config';

const valid = {
  DATABASE_URL: 'postgres://app_user:pw@127.0.0.1:5432/tracker',
  REDIS_URL: 'redis://127.0.0.1:6379/0',
  INGEST_SECRET: 'x'.repeat(32),
  APP_URL: 'http://localhost:5173/',
  BETTER_AUTH_SECRET: 'y'.repeat(32),
  SMTP_URL: 'smtp://127.0.0.1:1025',
  MAIL_FROM: 'Fleet Tracker <no-reply@example.com>',
  WEB_ORIGINS: 'http://localhost:5173',
  TRACCAR_URL: 'http://127.0.0.1:8082',
  TRACCAR_TOKEN: 'token',
  GPS_GATEWAY_PUBLIC_URL: 'https://gps.example',
  BULL_BOARD_USERNAME: 'admin',
  BULL_BOARD_PASSWORD: 'short',
  STORAGE_ENDPOINT: 'http://127.0.0.1:9000',
  STORAGE_BUCKET: 'tracker',
  STORAGE_ACCESS_KEY_ID: 'key',
  STORAGE_SECRET_ACCESS_KEY: 'secret',
};

describe('loadConfig', () => {
  it('names every missing variable', () => {
    expect(() => loadConfig({})).toThrow(/DATABASE_URL[\s\S]*INGEST_SECRET/);
  });

  it('refuses a short ingest secret without printing it', () => {
    const load = () => loadConfig({ ...valid, INGEST_SECRET: 'tiny-secret' });
    expect(load).toThrow(/INGEST_SECRET/);
    expect(load).not.toThrow(/tiny-secret/);
  });

  it('accepts several web origins separated by commas', () => {
    const WEB_ORIGINS = 'http://localhost:5173, https://web.example';
    expect(loadConfig({ ...valid, WEB_ORIGINS }).webOrigins).toEqual([
      'http://localhost:5173',
      'https://web.example',
    ]);
  });

  it('refuses a web origin that is not a URL', () => {
    const WEB_ORIGINS = 'http://localhost:5173,web.example';
    expect(() => loadConfig({ ...valid, WEB_ORIGINS })).toThrow(/WEB_ORIGINS/);
  });

  it('refuses a Bull Board username that could never sign in', () => {
    const load = () => loadConfig({ ...valid, BULL_BOARD_USERNAME: 'ad:min' });
    expect(load).toThrow(/BULL_BOARD_USERNAME/);
  });

  it('refuses a short auth secret without printing it', () => {
    const load = () => loadConfig({ ...valid, BETTER_AUTH_SECRET: 'tiny-secret' });
    expect(load).toThrow(/BETTER_AUTH_SECRET/);
    expect(load).not.toThrow(/tiny-secret/);
  });

  it('drops the slash at the end of the app address, because links add their own', () => {
    expect(loadConfig(valid).auth.appUrl).toBe('http://localhost:5173');
  });

  it('uses port 3000 by default', () => {
    expect(loadConfig(valid).apiPort).toBe(3000);
  });

  it('refuses a time zone that does not exist', () => {
    const load = () => loadConfig({ ...valid, BUSINESS_TIME_ZONE: 'Asia/Nowhere' });
    expect(load).toThrow(/BUSINESS_TIME_ZONE/);
  });
});
