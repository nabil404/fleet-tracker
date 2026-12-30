import { runMigrations } from '@/db/run-migrations';

export default async function setup() {
  await runMigrations(process.env.TEST_MIGRATION_DATABASE_URL!);
}
