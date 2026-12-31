import { randomUUID } from 'node:crypto';
import { buffer } from 'node:stream/consumers';
import { StorageService } from '@/modules/storage/storage.service';
import { testConfig } from '@test/utils/config';

const storage = new StorageService(testConfig);
const key = () => `test/${randomUUID()}`;
const read = async (name: string) => {
  const stream = await storage.get(name);
  return stream && (await buffer(stream)).toString();
};

it('returns what was put, and replaces it', async () => {
  const name = key();
  await storage.put(name, Buffer.from('first'), 'text/plain');
  expect(await read(name)).toBe('first');
  await storage.put(name, Buffer.from('second'), 'text/plain');
  expect(await read(name)).toBe('second');
});

it('returns null for a key that does not exist', async () => {
  expect(await storage.get(key())).toBeNull();
});

it('deletes, and does not mind deleting twice', async () => {
  const name = key();
  await storage.put(name, Buffer.from('gone soon'), 'text/plain');
  await storage.delete(name);
  await storage.delete(name);
  expect(await storage.get(name)).toBeNull();
});

it('creates a bucket that exists already without failing', async () => {
  await storage.createBucket();
});

it.each([
  ['nothing listens at the address', { endpoint: 'http://127.0.0.1:1' }],
  ['the password is wrong', { secretAccessKey: 'wrong' }],
  ['the bucket does not exist', { bucket: 'tracker-no-such-bucket' }],
])('answers STORAGE_UNAVAILABLE when %s', async (_, wrong) => {
  const broken = new StorageService({ storage: { ...testConfig.storage, ...wrong } });
  const refused = { code: 'STORAGE_UNAVAILABLE' };
  await expect(broken.put(key(), Buffer.from('x'), 'text/plain')).rejects.toMatchObject(refused);
  await expect(broken.get(key())).rejects.toMatchObject(refused);
});
