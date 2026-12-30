import { createBullBoard } from '@bull-board/api';
import { BullMQAdapter } from '@bull-board/api/bullMQAdapter';
import { ExpressAdapter } from '@bull-board/express';
import type { INestApplication } from '@nestjs/common';
import type { Queue } from 'bullmq';
import type { RequestHandler } from 'express';
import type { AppConfig } from '@/config/config.js';
import { sameSecret } from '@/common/utils/same-secret.js';

const PATH = '/queues';

type Login = AppConfig['bullBoardLogin'];

/** Serves a page that shows the queues and can retry or delete their jobs. */
export function mountBullBoard(app: INestApplication, queues: Queue[], login: Login) {
  const serverAdapter = new ExpressAdapter();
  serverAdapter.setBasePath(PATH);
  createBullBoard({ queues: queues.map((queue) => new BullMQAdapter(queue)), serverAdapter });
  app.use(PATH, requireLogin(login), serverAdapter.getRouter());
}

/** HTTP Basic, so the browser shows its own sign-in box. */
function requireLogin({ username, password }: Login): RequestHandler {
  const expected = `Basic ${Buffer.from(`${username}:${password}`).toString('base64')}`;
  return (request, response, next) => {
    if (sameSecret(request.header('Authorization') ?? '', expected)) return next();
    response.set('WWW-Authenticate', 'Basic realm="Bull Board"').sendStatus(401);
  };
}
