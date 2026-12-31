import type { INestApplication } from '@nestjs/common';
import { getQueueToken } from '@nestjs/bullmq';
import type { Queue } from 'bullmq';
import request from 'supertest';
import { TELEMETRY_QUEUE } from '@/modules/telemetry/telemetry-queue';
import { testConfig } from '@test/utils/config';
import { noFix, payload } from '@test/utils/payload';
import { startApi } from '@test/utils/start-api';

describe('POST /api/v1/telemetry', () => {
  let app: INestApplication;
  let queue: Queue;

  beforeAll(async () => {
    app = await startApi(testConfig);
    queue = app.get(getQueueToken(TELEMETRY_QUEUE));
  });
  beforeEach(() => queue.obliterate({ force: true }));
  afterAll(() => app.close());

  const post = (body: object, secret?: string) => {
    const call = request(app.getHttpServer()).post('/api/v1/telemetry');
    return (secret === undefined ? call : call.set('X-Ingest-Secret', secret)).send(body);
  };

  it('queues a valid position', async () => {
    await post(payload(), testConfig.ingestSecret).expect(202);
    const jobs = await queue.getWaiting();
    expect(jobs.map((job) => job.data)).toEqual([
      {
        source: 'traccar',
        trackerUniqueId: 'phone-1',
        recordedAt: '2026-12-28T10:00:00.000Z',
        location: {
          latitude: 23.8103,
          longitude: 90.4125,
          speedKmh: 18.52,
          course: 90,
          altitudeM: 8,
          accuracyM: 5,
        },
        ignition: null,
        batteryPercent: null,
      },
    ]);
  });

  it('queues a report without a GPS fix', async () => {
    const report = payload(noFix('2026-12-28T10:00:03.000+00:00', { batteryLevel: 70 }));
    await post(report, testConfig.ingestSecret).expect(202);
    const jobs = await queue.getWaiting();
    expect(jobs.map((job) => job.data)).toMatchObject([
      { recordedAt: '2026-12-28T10:00:03.000Z', location: null, batteryPercent: 70 },
    ]);
  });

  it('accepts a position from the future without queueing it, so Traccar does not resend it', async () => {
    const future = payload({ fixTime: '2099-01-01T00:00:00.000+00:00' });
    await post(future, testConfig.ingestSecret).expect(202);
    expect(await queue.count()).toBe(0);
  });

  it.each([
    ['a missing secret', undefined],
    ['a wrong secret of the same length', 'x'.repeat(testConfig.ingestSecret.length)],
    ['a wrong secret of another length', 'short'],
  ])('refuses %s', async (_, secret) => {
    const { body } = await post(payload(), secret).expect(401);
    expect(body).toEqual({ error: { code: 'HTTP_401', message: 'Unauthorized', params: {} } });
    expect(await queue.count()).toBe(0);
  });

  it('is not served without a version', async () => {
    await request(app.getHttpServer())
      .post('/telemetry')
      .set('X-Ingest-Secret', testConfig.ingestSecret)
      .send(payload())
      .expect(404);
  });

  it('refuses a body that is not JSON', async () => {
    const { body } = await request(app.getHttpServer())
      .post('/api/v1/telemetry')
      .set('X-Ingest-Secret', testConfig.ingestSecret)
      .set('Content-Type', 'application/json')
      .send('{"position":')
      .expect(400);
    expect(body.error.code).toBe('HTTP_400');
  });

  it('refuses a bad payload and names the invalid fields', async () => {
    const bad = payload({ latitude: 91, fixTime: 'yesterday' });
    const { body } = await post(bad, testConfig.ingestSecret).expect(400);
    expect(body.error).toMatchObject({
      code: 'VALIDATION_FAILED',
      fields: {
        'position.latitude': [{ code: 'MAX_VALUE', params: { max: 90 } }],
        'position.fixTime': [{ code: 'INVALID_FORMAT', params: { format: 'datetime' } }],
      },
    });
    expect(await queue.count()).toBe(0);
  });
});

it('answers 503 within 2 seconds when Redis is down', async () => {
  const app = await startApi({ ...testConfig, redisUrl: 'redis://127.0.0.1:1' });
  try {
    const started = Date.now();
    const { body } = await request(app.getHttpServer())
      .post('/api/v1/telemetry')
      .set('X-Ingest-Secret', testConfig.ingestSecret)
      .send(payload())
      .expect(503);
    expect(body.error.code).toBe('HTTP_503');
    expect(Date.now() - started).toBeLessThan(2000);
  } finally {
    await app.close();
  }
});
