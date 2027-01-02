import { Inject, Injectable, NotFoundException, StreamableFile } from '@nestjs/common';
import { and, eq, lt, notExists, sql } from 'drizzle-orm';
import { DB, type Database } from '@/db/database';
import { drivers, files, member, organization, vehiclePapers } from '@/db/schema';
import { withCompany, type Transaction } from '@/db/with-company';
import { StorageService } from '../storage/storage.service';
import { convertUpload, type UploadUse } from './convert-upload';

/** Longer than any upload takes, so the cleanup never deletes a file that is being saved. */
const UNUSED_FOR = sql`interval '1 hour'`;

/**
 * Keeps uploads. Nothing here deletes a file that was replaced: removeUnused() does that for
 * every file that nothing refers to, whatever the reason.
 */
@Injectable()
export class FilesService {
  constructor(
    @Inject(DB) private readonly db: Database,
    private readonly storage: StorageService,
  ) {}

  /** Stores an upload, then lets `attach` refer to it. Without the storage nothing changes. */
  async save<T>(
    companyId: string,
    bytes: Buffer,
    use: UploadUse,
    attach: (tx: Transaction, fileId: string) => Promise<T>,
  ): Promise<T> {
    const { body, contentType } = await convertUpload(bytes, use);
    // The row comes first, so that the cleanup knows of a file whose upload was cut off.
    const [{ id }] = await withCompany(this.db, companyId, (tx) =>
      tx.insert(files).values({ companyId, contentType, sizeBytes: body.length }).returning(),
    );
    await this.storage.put(fileKey(companyId, id), body, contentType);
    return withCompany(this.db, companyId, (tx) => attach(tx, id));
  }

  async open(companyId: string, fileId: string | null | undefined): Promise<StreamableFile> {
    const [file] = fileId
      ? await withCompany(this.db, companyId, (tx) =>
          tx
            .select()
            .from(files)
            .where(and(eq(files.companyId, companyId), eq(files.id, fileId))),
        )
      : [];
    const stream = file && (await this.storage.get(fileKey(companyId, file.id)));
    if (!stream) throw new NotFoundException('No such file');
    return new StreamableFile(stream, {
      type: file.contentType,
      length: file.sizeBytes,
      // A PDF can hold scripts, so it opens outside this site.
      disposition: file.contentType === 'application/pdf' ? 'attachment' : 'inline',
    });
  }

  /** Can run at any time, and again after a crash. Returns how many files it deleted. */
  async removeUnused(): Promise<number> {
    let removed = 0;
    for (const { id: companyId } of await this.db
      .select({ id: organization.id })
      .from(organization)) {
      const unused = await withCompany(this.db, companyId, (tx) =>
        tx.select({ id: files.id }).from(files).where(isUnused(tx, companyId)),
      );
      for (const { id } of unused) {
        // The row goes first, because the foreign keys refuse it when something still refers to
        // the file. If the storage then fails, the row comes back and the next run tries again.
        await withCompany(this.db, companyId, async (tx) => {
          await tx.delete(files).where(and(eq(files.companyId, companyId), eq(files.id, id)));
          await this.storage.delete(fileKey(companyId, id));
        });
        removed += 1;
      }
    }
    return removed;
  }
}

const fileKey = (companyId: string, fileId: string) => `${companyId}/${fileId}`;

/** Needs every column that refers to a file. */
const isUnused = (tx: Transaction, companyId: string) =>
  and(
    eq(files.companyId, companyId),
    lt(files.createdAt, sql`now() - ${UNUSED_FOR}`),
    notExists(
      tx
        .select({ one: sql`1` })
        .from(vehiclePapers)
        .where(eq(vehiclePapers.fileId, files.id)),
    ),
    notExists(
      tx
        .select({ one: sql`1` })
        .from(drivers)
        .where(eq(drivers.photoFileId, files.id)),
    ),
    notExists(
      tx
        .select({ one: sql`1` })
        .from(member)
        .where(eq(member.photoFileId, files.id)),
    ),
  );
