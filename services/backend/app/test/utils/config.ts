import type { AppConfig } from '@/config/config';

export const testConfig: AppConfig = {
  databaseUrl: process.env.TEST_DATABASE_URL!,
  redisUrl: process.env.TEST_REDIS_URL!,
  apiPort: 0,
  ingestSecret: 'test-secret-that-is-long-enough-0123',
  webOrigins: ['http://localhost:5173', 'https://web.example'],
  auth: {
    appUrl: 'http://localhost:5173',
    secret: 'test-auth-secret-that-is-long-enough',
    trustedOrigins: ['http://localhost:5173', 'https://web.example'],
    // Every request in a test has the same address.
    rateLimit: false,
  },
  smtpUrl: 'smtp://127.0.0.1:1',
  mailFrom: 'Fleet Tracker <test@example.com>',
  traccarUrl: 'http://127.0.0.1:1',
  traccarToken: 'unused',
  gpsGatewayPublicUrl: 'https://gps.example',
  bullBoardLogin: { username: 'unused', password: 'unused' },
  // The storage container in compose.yaml. Fixed here, so that tests never reach a real bucket.
  storage: {
    endpoint: 'http://127.0.0.1:9000',
    region: 'auto',
    bucket: 'tracker-test',
    accessKeyId: 'tracker-dev',
    secretAccessKey: 'tracker-dev-secret',
  },
  timeZone: 'Asia/Dhaka',
};
