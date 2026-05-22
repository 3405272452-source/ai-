import { and, desc, eq, sql } from 'drizzle-orm';
import { getExecutor, type DbExecutor } from '@server/lib/drizzle/db';
import * as schema from '@server/lib/drizzle/schema';

export type WorldEventRecord = typeof schema.worldEvents.$inferSelect;
export type WorldEventInsert = typeof schema.worldEvents.$inferInsert;

export async function create(
  row: WorldEventInsert,
  q: DbExecutor = getExecutor(),
): Promise<WorldEventRecord> {
  const [result] = await q
    .insert(schema.worldEvents)
    .values(row)
    .returning();
  return result;
}

export async function findById(
  id: string,
  q: DbExecutor = getExecutor(),
): Promise<WorldEventRecord | undefined> {
  const [result] = await q
    .select()
    .from(schema.worldEvents)
    .where(eq(schema.worldEvents.id, id))
    .limit(1);
  return result;
}

export async function findBySimulationId(
  simulationId: string,
  q: DbExecutor = getExecutor(),
): Promise<WorldEventRecord[]> {
  return q
    .select()
    .from(schema.worldEvents)
    .where(eq(schema.worldEvents.simulationId, simulationId))
    .orderBy(schema.worldEvents.worldTime);
}

export async function findBySimulationIdPaginated(
  simulationId: string,
  options: { page?: number; pageSize?: number } = {},
  q: DbExecutor = getExecutor(),
): Promise<{ items: WorldEventRecord[]; total: number }> {
  const { page = 1, pageSize = 20 } = options;
  const where = eq(schema.worldEvents.simulationId, simulationId);

  const [countResult] = await q
    .select({ count: sql<number>`count(*)::int` })
    .from(schema.worldEvents)
    .where(where);

  const items = await q
    .select()
    .from(schema.worldEvents)
    .where(where)
    .orderBy(desc(schema.worldEvents.createdAt))
    .limit(pageSize)
    .offset((page - 1) * pageSize);

  return { items, total: countResult?.count ?? 0 };
}

export async function findBySimulationIdAndType(
  simulationId: string,
  eventType: string,
  q: DbExecutor = getExecutor(),
): Promise<WorldEventRecord[]> {
  return q
    .select()
    .from(schema.worldEvents)
    .where(
      and(
        eq(schema.worldEvents.simulationId, simulationId),
        eq(schema.worldEvents.eventType, eventType),
      ),
    )
    .orderBy(schema.worldEvents.worldTime);
}

export async function findByCausedByEventId(
  causedByEventId: string,
  q: DbExecutor = getExecutor(),
): Promise<WorldEventRecord[]> {
  return q
    .select()
    .from(schema.worldEvents)
    .where(eq(schema.worldEvents.causedByEventId, causedByEventId));
}

export async function deleteById(
  id: string,
  q: DbExecutor = getExecutor(),
): Promise<void> {
  await q.delete(schema.worldEvents).where(eq(schema.worldEvents.id, id));
}
