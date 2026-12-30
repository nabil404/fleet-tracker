import { runMigrations } from './run-migrations.js';

const url = process.env.MIGRATION_DATABASE_URL;
if (!url) throw new Error('MIGRATION_DATABASE_URL is not set');
await runMigrations(url);
console.log('Database is up to date.');
