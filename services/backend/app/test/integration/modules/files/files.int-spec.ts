import type { INestApplication } from '@nestjs/common';
import { sql } from 'drizzle-orm';
import { files } from '@/db/schema';
import { withCompany } from '@/db/with-company';
import { FilesService } from '@/modules/files/files.service';
import { StorageService } from '@/modules/storage/storage.service';
import { testConfig } from '@test/utils/config';
import { COMPANY, COMPANY_B, executeAs, resetDb, testDb } from '@test/utils/database';
import { Fleet, jpeg } from '@test/utils/fleet';
import { addPerson, Browser } from '@test/utils/people';
import { startApi } from '@test/utils/start-api';

const db = testDb();
const storage = new StorageService(testConfig);
const cleanup = new FilesService(db, storage);
const broken = {
  ...testConfig,
  storage: { ...testConfig.storage, endpoint: 'http://127.0.0.1:1' },
};
let app: INestApplication;
let appWithoutStorage: INestApplication;
let owner: Browser;
let fleet: Fleet;

beforeAll(async () => {
  app = await startApi(testConfig);
  appWithoutStorage = await startApi(broken);
});
beforeEach(async () => {
  await resetDb(db);
  await addPerson(db, 'owner@example.com');
  owner = new Browser(app);
  await owner.signIn('owner@example.com');
  fleet = await Fleet.of(owner);
});
afterAll(async () => {
  await app.close();
  await appWithoutStorage.close();
  await db.$client.end();
});

const fileIds = async () =>
  (await withCompany(db, COMPANY, (tx) => tx.select({ id: files.id }).from(files))).map(
    ({ id }) => id,
  );
const isStored = async (id: string) => {
  const stream = await storage.get(`${COMPANY}/${id}`);
  stream?.destroy();
  return stream !== null;
};
const makeOld = () =>
  executeAs(db, COMPANY, sql`update files set created_at = now() - interval '61 minutes'`);

describe('cleanup', () => {
  it('deletes what was replaced or removed, and keeps what is in use', async () => {
    const { id: driverId } = await fleet.addDriver();
    const { id: vehicleId } = await fleet.addVehicle();
    const photo = `/drivers/${driverId}/photo`;
    const paper = (kind: string) => `/vehicles/${vehicleId}/papers/${kind}/file`;
    await owner.upload(photo, await jpeg());
    const [replaced] = await fileIds();
    await owner.upload(photo, await jpeg());
    await owner.upload(paper('fitness'), await jpeg());
    await owner.upload(paper('insurance'), await jpeg());
    await owner.delete(paper('insurance'));
    expect(await fileIds()).toHaveLength(4);
    await makeOld();

    expect(await cleanup.removeUnused()).toBe(2);
    expect(await fileIds()).toHaveLength(2);
    expect(await isStored(replaced)).toBe(false);
    expect((await owner.get(photo)).status).toBe(200);
    expect((await owner.get(paper('fitness'))).status).toBe(200);
    expect(await cleanup.removeUnused()).toBe(0);
  });

  it('leaves a new file alone, because its upload may still be running', async () => {
    const { id } = await fleet.addDriver();
    await owner.upload(`/drivers/${id}/photo`, await jpeg());
    await owner.delete(`/drivers/${id}/photo`);
    expect(await cleanup.removeUnused()).toBe(0);
    expect(await fileIds()).toHaveLength(1);
  });

  it('keeps the files of removed records, for Undo', async () => {
    const { id } = await fleet.addDriver();
    await owner.upload(`/drivers/${id}/photo`, await jpeg());
    await owner.delete(`/drivers/${id}`);
    await makeOld();
    expect(await cleanup.removeUnused()).toBe(0);
  });

  it('tries again after the storage was away', async () => {
    const { id } = await fleet.addDriver();
    await owner.upload(`/drivers/${id}/photo`, await jpeg());
    await owner.delete(`/drivers/${id}/photo`);
    await makeOld();
    const withoutStorage = new FilesService(db, new StorageService(broken));
    await expect(withoutStorage.removeUnused()).rejects.toMatchObject({
      code: 'STORAGE_UNAVAILABLE',
    });
    expect(await fileIds()).toHaveLength(1);
    expect(await cleanup.removeUnused()).toBe(1);
  });

  it('works for every company', async () => {
    for (const companyId of [COMPANY, COMPANY_B]) {
      await withCompany(db, companyId, (tx) =>
        tx.insert(files).values({
          companyId,
          contentType: 'image/webp',
          sizeBytes: 1,
          createdAt: new Date('2026-12-01'),
        }),
      );
    }
    expect(await cleanup.removeUnused()).toBe(2);
  });
});

it('answers 503 without the storage, and keeps the old photo', async () => {
  const { id } = await fleet.addDriver();
  const { body: before } = await owner.upload(`/drivers/${id}/photo`, await jpeg());
  const cutOff = new Browser(appWithoutStorage);
  await cutOff.signIn('owner@example.com');
  const unavailable = { status: 503, body: { error: { code: 'STORAGE_UNAVAILABLE' } } };
  expect(await cutOff.upload(`/drivers/${id}/photo`, await jpeg())).toMatchObject(unavailable);
  expect(await cutOff.get(`/drivers/${id}/photo`)).toMatchObject(unavailable);
  expect((await owner.get(`/drivers/${id}`)).body).toEqual(before);
});
