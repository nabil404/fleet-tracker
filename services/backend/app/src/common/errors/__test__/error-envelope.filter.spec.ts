import {
  Body,
  Controller,
  Get,
  NotFoundException,
  Post,
  type INestApplication,
} from '@nestjs/common';
import { APP_FILTER } from '@nestjs/core';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { ErrorEnvelopeFilter } from '../error-envelope.filter.js';
import { ValidationFailedException } from '../validation-failed.exception.js';

const fields = {
  name: [{ code: 'MIN_LENGTH' as const, message: 'Too small', params: { min: 1 } }],
};

@Controller()
class FailingController {
  @Get('validation')
  validation() {
    throw new ValidationFailedException(fields);
  }

  @Get('missing')
  missing() {
    throw new NotFoundException('No such vehicle');
  }

  @Get('crash')
  crash() {
    throw new Error('password=hunter2');
  }

  @Post('echo')
  echo(@Body() body: unknown) {
    return body;
  }
}

describe('ErrorEnvelopeFilter', () => {
  let app: INestApplication;

  beforeAll(async () => {
    const module = await Test.createTestingModule({
      controllers: [FailingController],
      providers: [{ provide: APP_FILTER, useClass: ErrorEnvelopeFilter }],
    }).compile();
    app = module.createNestApplication({ logger: false });
    await app.init();
  });
  afterAll(() => app.close());

  const get = (path: string) => request(app.getHttpServer()).get(path);
  const send = (body: string) =>
    request(app.getHttpServer()).post('/echo').type('application/json').send(body);

  it('lists the invalid fields', async () => {
    const { body } = await get('/validation').expect(400);
    expect(body).toEqual({
      error: { code: 'VALIDATION_FAILED', message: 'Validation failed', params: {}, fields },
    });
  });

  it('gives an error without its own code HTTP_<status>', async () => {
    const { body } = await get('/missing').expect(404);
    expect(body).toEqual({ error: { code: 'HTTP_404', message: 'No such vehicle', params: {} } });
  });

  it('covers a route that does not exist', async () => {
    const { body } = await get('/nowhere').expect(404);
    expect(body.error).toMatchObject({ code: 'HTTP_404', params: {} });
  });

  it('covers a body that is not valid JSON', async () => {
    const { body } = await send('{').expect(400);
    expect(body.error).toMatchObject({ code: 'HTTP_400', params: {} });
  });

  it('keeps the status of a body that is too large', async () => {
    const { body } = await send(JSON.stringify({ text: 'x'.repeat(200_000) })).expect(413);
    expect(body.error).toMatchObject({ code: 'HTTP_413', params: {} });
  });

  it('hides the details of an unexpected error', async () => {
    const { body } = await get('/crash').expect(500);
    expect(body).toEqual({
      error: { code: 'HTTP_500', message: 'Internal server error', params: {} },
    });
  });
});
