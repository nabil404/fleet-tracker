import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { mountBullBoard } from '../bull-board.js';

const username = 'board-user';
const password = 'test-password';
let app: INestApplication;

beforeAll(async () => {
  app = (await Test.createTestingModule({}).compile()).createNestApplication();
  mountBullBoard(app, [], { username, password });
  await app.init();
});
afterAll(() => app.close());

describe('Bull Board login', async () => {
  it.each(['/queues', '/queues/api/queues'])('asks for a login on %s', async (path) => {
    const response = await request(app.getHttpServer()).get(path).expect(401);
    expect(response.headers['www-authenticate']).toMatch(/^Basic/);
  });

  it('refuses changes without a login', async () => {
    await request(app.getHttpServer()).put('/queues/api/queues/telemetry/clean/failed').expect(401);
  });

  it.each([
    [username, 'wrong'],
    ['someone', password],
  ])('refuses %s with password %s', async (user, pass) => {
    await request(app.getHttpServer()).get('/queues').auth(user, pass).expect(401);
  });

  it('opens with the right login', async () => {
    await request(app.getHttpServer()).get('/queues').auth(username, password).expect(200);
  });
});
