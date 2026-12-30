import { NestFactory } from '@nestjs/core';
import { WorkerModule } from './worker.module';

const app = await NestFactory.createApplicationContext(WorkerModule);
// Lets running jobs finish before the process exits.
app.enableShutdownHooks();
