import { loadConfig } from '../config/config';
import { StorageService } from '../modules/storage/storage.service';

const config = loadConfig(process.env);
const storage = new StorageService(config);
await storage.createBucket();
storage.onApplicationShutdown();
console.log(`The bucket ${config.storage.bucket} is ready.`);
