import { Global, Inject, Module, type OnApplicationShutdown } from '@nestjs/common';
import { CONFIG, loadConfig, type AppConfig } from '../config/config.js';
import { createDatabase, DB, type Database } from './database.js';

/** Provides the checked environment and the database to every other module. */
@Global()
@Module({
  providers: [
    { provide: CONFIG, useFactory: () => loadConfig(process.env) },
    {
      provide: DB,
      inject: [CONFIG],
      useFactory: (config: AppConfig) => createDatabase(config.databaseUrl),
    },
  ],
  exports: [CONFIG, DB],
})
export class DatabaseModule implements OnApplicationShutdown {
  constructor(@Inject(DB) private readonly db: Database) {}

  async onApplicationShutdown() {
    await this.db.$client.end();
  }
}
