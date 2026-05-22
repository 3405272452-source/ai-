import { and, desc, eq, sql } from 'drizzle-orm';
import { getExecutor, type DbExecutor } from '@server/lib/drizzle/db';
import * as schema from '@server/lib/drizzle/schema';

export type CharacterMemoryRecord =
  typeof schema.characterMemories.$inferSelect;
export type CharacterMemoryInsert =
  typeof schema.characterMemories.$inferInsert;

export async function create(
  row: CharacterMemoryInsert,
  q: DbExecutor = getExecutor(),
): Promise<CharacterMemoryRecord> {
  const [result] = await q
    .insert(schema.characterMemories)
    .values(row)
    .returning();
  return result;
}

export async function findById(
  id: string,
  q: DbExecutor = getExecutor(),
): Promise<CharacterMemoryRecord | undefined> {
  const [result] = await q
    .select()
    .from(schema.characterMemories)
    .where(eq(schema.characterMemories.id, id))
    .limit(1);
  return result;
}

export async function findByCharacterId(
  characterId: string,
  q: DbExecutor = getExecutor(),
): Promise<CharacterMemoryRecord[]> {
  return q
    .select()
    .from(schema.characterMemories)
    .where(eq(schema.characterMemories.characterId, characterId))
    .orderBy(desc(schema.characterMemories.createdAt));
}

export async function findByCharacterIdAndType(
  characterId: string,
  memoryType: string,
  q: DbExecutor = getExecutor(),
): Promise<CharacterMemoryRecord[]> {
  return q
    .select()
    .from(schema.characterMemories)
    .where(
      and(
        eq(schema.characterMemories.characterId, characterId),
        eq(schema.characterMemories.memoryType, memoryType),
      ),
    )
    .orderBy(desc(schema.characterMemories.createdAt));
}

export async function findByCharacterIdAndLevel(
  characterId: string,
  level: number,
  q: DbExecutor = getExecutor(),
): Promise<CharacterMemoryRecord[]> {
  return q
    .select()
    .from(schema.characterMemories)
    .where(
      and(
        eq(schema.characterMemories.characterId, characterId),
        eq(schema.characterMemories.level, level),
      ),
    )
    .orderBy(desc(schema.characterMemories.createdAt));
}

export async function findTopRecalled(
  characterId: string,
  limit = 10,
  q: DbExecutor = getExecutor(),
): Promise<CharacterMemoryRecord[]> {
  return q
    .select()
    .from(schema.characterMemories)
    .where(eq(schema.characterMemories.characterId, characterId))
    .orderBy(desc(schema.characterMemories.recallCount))
    .limit(limit);
}

export async function findBySourceEventId(
  sourceEventId: string,
  q: DbExecutor = getExecutor(),
): Promise<CharacterMemoryRecord[]> {
  return q
    .select()
    .from(schema.characterMemories)
    .where(eq(schema.characterMemories.sourceEventId, sourceEventId));
}

export async function sumContentLengthByCharacterId(
  characterId: string,
  q: DbExecutor = getExecutor(),
): Promise<number> {
  const [result] = await q
    .select({
      total: sql<number>`coalesce(sum(${schema.characterMemories.contentLength}), 0)::int`,
    })
    .from(schema.characterMemories)
    .where(eq(schema.characterMemories.characterId, characterId));
  return result.total;
}

export async function countByCharacterId(
  characterId: string,
  q: DbExecutor = getExecutor(),
): Promise<number> {
  const [result] = await q
    .select({ count: sql<number>`count(*)::int` })
    .from(schema.characterMemories)
    .where(eq(schema.characterMemories.characterId, characterId));
  return result.count;
}

export async function updateById(
  id: string,
  updates: Partial<CharacterMemoryInsert>,
  q: DbExecutor = getExecutor(),
): Promise<CharacterMemoryRecord | undefined> {
  const [result] = await q
    .update(schema.characterMemories)
    .set(updates)
    .where(eq(schema.characterMemories.id, id))
    .returning();
  return result;
}

export async function updateRecallCount(
  id: string,
  q: DbExecutor = getExecutor(),
): Promise<void> {
  await q
    .update(schema.characterMemories)
    .set({
      recallCount: sql`${schema.characterMemories.recallCount} + 1`,
      lastRecalledAt: new Date(),
    })
    .where(eq(schema.characterMemories.id, id));
}

export async function deleteById(
  id: string,
  q: DbExecutor = getExecutor(),
): Promise<void> {
  await q.delete(schema.characterMemories).where(eq(schema.characterMemories.id, id));
}

export async function updateEmbedding(
  id: string,
  embedding: number[],
  q: DbExecutor = getExecutor(),
): Promise<void> {
  await q
    .update(schema.characterMemories)
    .set({ embedding } as Partial<CharacterMemoryInsert>)
    .where(eq(schema.characterMemories.id, id));
}

export async function deleteByCharacterId(
  characterId: string,
  q: DbExecutor = getExecutor(),
): Promise<void> {
  await q
    .delete(schema.characterMemories)
    .where(eq(schema.characterMemories.characterId, characterId));
}

export interface VectorSearchResult {
  memory: CharacterMemoryRecord;
  similarity: number;
}

export async function findSimilarByEmbedding(
  characterId: string,
  embedding: number[],
  limit = 10,
  minSimilarity = 0.5,
  q: DbExecutor = getExecutor(),
): Promise<VectorSearchResult[]> {
  const vectorStr = `[${embedding.join(',')}]`;
  const result = await q.execute(
    sql`SELECT
          m.id, m.character_id, m.memory_type, m.level, m.title, m.content,
          m.content_length, m.importance, m.emotional_intensity, m.recall_count,
          m.clarity, m.confidence, m.secrecy, m.world_time, m.last_recalled_at,
          m.last_recalled_world_time, m.source_event_id, m.related_character_ids,
          m.related_location_ids, m.tags, m.created_at, m.updated_at,
          1 - (m.embedding <=> ${vectorStr}::vector) AS similarity
        FROM wanjiedaoyou_character_memories m
        WHERE m.character_id = ${characterId}
          AND m.embedding IS NOT NULL
          AND 1 - (m.embedding <=> ${vectorStr}::vector) > ${minSimilarity}
        ORDER BY similarity DESC
        LIMIT ${limit}`,
  );

  return (result as unknown as Array<Record<string, unknown>>).map((row) => {
    const { similarity, ...fields } = row;
    return {
      memory: fields as unknown as CharacterMemoryRecord,
      similarity: similarity as number,
    };
  });
}
