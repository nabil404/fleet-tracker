import type { AppConfig } from '@/config/config.js';

export const testConfig: AppConfig = {
  databaseUrl: process.env.TEST_DATABASE_URL!,
  redisUrl: process.env.TEST_REDIS_URL!,
  apiPort: 0,
  ingestSecret: 'test-secret-that-is-long-enough-0123',
  demoCompanyId: 'test-company',
  webOrigins: ['http://localhost:5173', 'https://web.example'],
  traccarUrl: 'http://127.0.0.1:1',
  traccarToken: 'unused',
  bullBoardLogin: { username: 'unused', password: 'unused' },
};
