import { and, desc, eq, sql } from 'drizzle-orm';
import { getExecutor, type DbExecutor } from '@server/lib/drizzle/db';
import * as schema from '@server/lib/drizzle/schema';

export type SimulationRecord = typeof schema.simulations.$inferSelect;
export type SimulationInsert = typeof schema.simulations.$inferInsert;

export async function create(
  row: SimulationInsert,
  q: DbExecutor = getExecutor(),
): Promise<SimulationRecord> {
  const [result] = await q
    .insert(schema.simulations)
    .values(row)
    .returning();
  return result;
}

export async function findById(
  id: string,
  q: DbExecutor = getExecutor(),
): Promise<SimulationRecord | undefined> {
  const [result] = await q
    .select()
    .from(schema.simulations)
    .where(eq(schema.simulations.id, id))
    .limit(1);
  return result;
}

export async function findByUserId(
  userId: string,
  q: DbExecutor = getExecutor(),
): Promise<SimulationRecord[]> {
  return q
    .select()
    .from(schema.simulations)
    .where(eq(schema.simulations.userId, userId))
    .orderBy(desc(schema.simulations.createdAt));
}

export async function findActiveByUserId(
  userId: string,
  q: DbExecutor = getExecutor(),
): Promise<SimulationRecord | null> {
  const [result] = await q
    .select()
    .from(schema.simulations)
    .where(
      and(
        eq(schema.simulations.userId, userId),
        eq(schema.simulations.status, 'active'),
      ),
    )
    .limit(1);
  return result ?? null;
}

export async function updateWorldState(
  id: string,
  updates: {
    currentWorldTime?: string;
    currentRound?: number;
    worldChronicle?: string;
    status?: string;
  },
  q: DbExecutor = getExecutor(),
): Promise<SimulationRecord | undefined> {
  const [result] = await q
    .update(schema.simulations)
    .set(updates)
    .where(eq(schema.simulations.id, id))
    .returning();
  return result;
}

export async function appendWorldChronicle(
  id: string,
  entry: string,
  q: DbExecutor = getExecutor(),
): Promise<SimulationRecord | undefined> {
  const [result] = await q
    .update(schema.simulations)
    .set({
      worldChronicle: sql`${schema.simulations.worldChronicle} || '\n' || ${entry}`,
    })
    .where(eq(schema.simulations.id, id))
    .returning();
  return result;
}

export async function deleteById(
  id: string,
  q: DbExecutor = getExecutor(),
): Promise<void> {
  await q.delete(schema.simulations).where(eq(schema.simulations.id, id));
}
