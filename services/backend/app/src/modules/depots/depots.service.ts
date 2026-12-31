import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import type { Depot } from '@tracker/types/depots';
import type { Page } from '@tracker/types/pagination';
import { and, asc, eq, ne, sql } from 'drizzle-orm';
import { CodedException } from '@/common/errors/coded.exception';
import { offsetOf, type PageRequest } from '@/common/pagination/pagination';
import { DB, type Database } from '@/db/database';
import { changeFleet } from '@/db/fleet-change';
import { depots } from '@/db/schema';
import { withCompany, type Transaction } from '@/db/with-company';

const depot = { id: depots.id, name: depots.name };

@Injectable()
export class DepotsService {
  constructor(@Inject(DB) private readonly db: Database) {}

  list(companyId: string, request: PageRequest): Promise<Page<Depot>> {
    const { page, limit } = request;
    const own = eq(depots.companyId, companyId);
    return withCompany(this.db, companyId, async (tx) => {
      const data = await tx
        .select(depot)
        .from(depots)
        .where(own)
        .orderBy(asc(depots.name), asc(depots.id))
        .limit(limit)
        .offset(offsetOf(request));
      return { data, pagination: { page, limit, total: await tx.$count(depots, own) } };
    });
  }

  create(companyId: string, name: string): Promise<Depot> {
    return changeFleet(this.db, companyId, async (tx) => {
      await refuseTakenName(tx, companyId, name);
      const [created] = await tx.insert(depots).values({ companyId, name }).returning(depot);
      return created;
    });
  }

  rename(companyId: string, id: string, name: string): Promise<Depot> {
    return changeFleet(this.db, companyId, async (tx) => {
      await refuseTakenName(tx, companyId, name, id);
      const [renamed] = await tx
        .update(depots)
        .set({ name })
        .where(and(eq(depots.companyId, companyId), eq(depots.id, id)))
        .returning(depot);
      if (!renamed) throw noSuchDepot();
      return renamed;
    });
  }
}

/** For a request that names a depot. Finds nothing for another company's. */
export async function requireDepot(tx: Transaction, companyId: string, id: string): Promise<void> {
  const known = await tx.$count(depots, and(eq(depots.companyId, companyId), eq(depots.id, id)));
  if (!known) throw noSuchDepot();
}

async function refuseTakenName(tx: Transaction, companyId: string, name: string, ownId?: string) {
  const taken = await tx.$count(
    depots,
    and(
      eq(depots.companyId, companyId),
      sql`lower(${depots.name}) = lower(${name})`,
      ownId ? ne(depots.id, ownId) : undefined,
    ),
  );
  if (taken) throw new CodedException(409, 'DEPOT_NAME_TAKEN', 'Another depot has this name');
}

const noSuchDepot = () => new NotFoundException('No such depot');
