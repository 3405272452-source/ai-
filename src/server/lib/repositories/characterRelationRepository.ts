import { and, eq, or } from 'drizzle-orm';
import { getExecutor, type DbExecutor } from '@server/lib/drizzle/db';
import * as schema from '@server/lib/drizzle/schema';

export type CharacterRelationRecord =
  typeof schema.characterRelations.$inferSelect;
export type CharacterRelationInsert =
  typeof schema.characterRelations.$inferInsert;

export async function create(
  row: CharacterRelationInsert,
  q: DbExecutor = getExecutor(),
): Promise<CharacterRelationRecord> {
  const [result] = await q
    .insert(schema.characterRelations)
    .values(row)
    .returning();
  return result;
}

export async function upsert(
  fromCharacterId: string,
  toCharacterId: string,
  updates: Partial<CharacterRelationInsert>,
  q: DbExecutor = getExecutor(),
): Promise<CharacterRelationRecord> {
  const existing = await findByFromAndTo(fromCharacterId, toCharacterId, q);
  if (existing) {
    const [result] = await q
      .update(schema.characterRelations)
      .set(updates)
      .where(eq(schema.characterRelations.id, existing.id))
      .returning();
    return result;
  }
  const [result] = await q
    .insert(schema.characterRelations)
    .values({
      fromCharacterId,
      toCharacterId,
      ...updates,
    } as CharacterRelationInsert)
    .returning();
  return result;
}

export async function findById(
  id: string,
  q: DbExecutor = getExecutor(),
): Promise<CharacterRelationRecord | undefined> {
  const [result] = await q
    .select()
    .from(schema.characterRelations)
    .where(eq(schema.characterRelations.id, id))
    .limit(1);
  return result;
}

export async function findByCharacterId(
  characterId: string,
  q: DbExecutor = getExecutor(),
): Promise<CharacterRelationRecord[]> {
  return q
    .select()
    .from(schema.characterRelations)
    .where(
      or(
        eq(schema.characterRelations.fromCharacterId, characterId),
        eq(schema.characterRelations.toCharacterId, characterId),
      ),
    );
}

export async function findByFromCharacterId(
  characterId: string,
  q: DbExecutor = getExecutor(),
): Promise<CharacterRelationRecord[]> {
  return q
    .select()
    .from(schema.characterRelations)
    .where(eq(schema.characterRelations.fromCharacterId, characterId));
}

export async function findByToCharacterId(
  characterId: string,
  q: DbExecutor = getExecutor(),
): Promise<CharacterRelationRecord[]> {
  return q
    .select()
    .from(schema.characterRelations)
    .where(eq(schema.characterRelations.toCharacterId, characterId));
}

export async function findByFromAndTo(
  fromCharacterId: string,
  toCharacterId: string,
  q: DbExecutor = getExecutor(),
): Promise<CharacterRelationRecord | undefined> {
  const [result] = await q
    .select()
    .from(schema.characterRelations)
    .where(
      and(
        eq(schema.characterRelations.fromCharacterId, fromCharacterId),
        eq(schema.characterRelations.toCharacterId, toCharacterId),
      ),
    )
    .limit(1);
  return result;
}

export async function updateById(
  id: string,
  updates: Partial<CharacterRelationInsert>,
  q: DbExecutor = getExecutor(),
): Promise<CharacterRelationRecord | undefined> {
  const [result] = await q
    .update(schema.characterRelations)
    .set(updates)
    .where(eq(schema.characterRelations.id, id))
    .returning();
  return result;
}

export async function deleteById(
  id: string,
  q: DbExecutor = getExecutor(),
): Promise<void> {
  await q
    .delete(schema.characterRelations)
    .where(eq(schema.characterRelations.id, id));
}
