import { Controller, Get, Version, type INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { configureApp } from '../configure-app.js';

@Controller('vehicles')
class VehiclesController {
  @Get()
  v1() {
    return { version: 1 };
  }

  @Get()
  @Version('2')
  v2() {
    return { version: 2 };
  }
}

describe('API versioning', () => {
  let app: INestApplication;

  beforeAll(async () => {
    const module = await Test.createTestingModule({ controllers: [VehiclesController] }).compile();
    app = module.createNestApplication({ logger: false });
    configureApp(app);
    await app.init();
  });
  afterAll(() => app.close());

  it.each([
    ['/api/v1/vehicles', 1],
    ['/api/v2/vehicles', 2],
  ])('serves %s', async (path, version) => {
    const { body } = await request(app.getHttpServer()).get(path).expect(200);
    expect(body).toEqual({ version });
  });

  it.each(['/vehicles', '/api/vehicles', '/v1/vehicles'])('does not serve %s', async (path) => {
    await request(app.getHttpServer()).get(path).expect(404);
  });
});
