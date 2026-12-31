import { runMigrations } from '@/db/run-migrations';
import { StorageService } from '@/modules/storage/storage.service';
import { testConfig } from './config';

export default async function setup() {
  await runMigrations(process.env.TEST_MIGRATION_DATABASE_URL!);
  await new StorageService(testConfig).createBucket();
}
