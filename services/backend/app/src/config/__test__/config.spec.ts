import { loadConfig } from '../config.js';

const valid = {
  DATABASE_URL: 'postgres://app_user:pw@127.0.0.1:5432/tracker',
  REDIS_URL: 'redis://127.0.0.1:6379/0',
  INGEST_SECRET: 'x'.repeat(32),
  DEMO_COMPANY_ID: 'demo-company',
  WEB_ORIGINS: 'http://localhost:5173',
  TRACCAR_URL: 'http://127.0.0.1:8082',
  TRACCAR_TOKEN: 'token',
  BULL_BOARD_USERNAME: 'admin',
  BULL_BOARD_PASSWORD: 'short',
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

  it('uses port 3000 by default', () => {
    expect(loadConfig(valid).apiPort).toBe(3000);
  });
});
