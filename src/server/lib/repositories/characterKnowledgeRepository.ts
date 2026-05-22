import { and, eq } from 'drizzle-orm';
import { getExecutor, type DbExecutor } from '@server/lib/drizzle/db';
import * as schema from '@server/lib/drizzle/schema';

export type CharacterKnowledgeRecord =
  typeof schema.characterKnowledge.$inferSelect;
export type CharacterKnowledgeInsert =
  typeof schema.characterKnowledge.$inferInsert;

export async function create(
  row: CharacterKnowledgeInsert,
  q: DbExecutor = getExecutor(),
): Promise<CharacterKnowledgeRecord> {
  const [result] = await q
    .insert(schema.characterKnowledge)
    .values(row)
    .returning();
  return result;
}

export async function findById(
  id: string,
  q: DbExecutor = getExecutor(),
): Promise<CharacterKnowledgeRecord | undefined> {
  const [result] = await q
    .select()
    .from(schema.characterKnowledge)
    .where(eq(schema.characterKnowledge.id, id))
    .limit(1);
  return result;
}

export async function findByCharacterId(
  characterId: string,
  q: DbExecutor = getExecutor(),
): Promise<CharacterKnowledgeRecord[]> {
  return q
    .select()
    .from(schema.characterKnowledge)
    .where(eq(schema.characterKnowledge.characterId, characterId));
}

export async function findByCharacterIdAndFactId(
  characterId: string,
  factId: string,
  q: DbExecutor = getExecutor(),
): Promise<CharacterKnowledgeRecord | undefined> {
  const [result] = await q
    .select()
    .from(schema.characterKnowledge)
    .where(
      and(
        eq(schema.characterKnowledge.characterId, characterId),
        eq(schema.characterKnowledge.factId, factId),
      ),
    )
    .limit(1);
  return result;
}

export async function findByCharacterIdAndSource(
  characterId: string,
  source: string,
  q: DbExecutor = getExecutor(),
): Promise<CharacterKnowledgeRecord[]> {
  return q
    .select()
    .from(schema.characterKnowledge)
    .where(
      and(
        eq(schema.characterKnowledge.characterId, characterId),
        eq(schema.characterKnowledge.source, source),
      ),
    );
}

export async function findFalseBeliefsByCharacterId(
  characterId: string,
  q: DbExecutor = getExecutor(),
): Promise<CharacterKnowledgeRecord[]> {
  return q
    .select()
    .from(schema.characterKnowledge)
    .where(
      and(
        eq(schema.characterKnowledge.characterId, characterId),
        eq(schema.characterKnowledge.isFalseBelief, true),
      ),
    );
}

export async function deleteById(
  id: string,
  q: DbExecutor = getExecutor(),
): Promise<void> {
  await q
    .delete(schema.characterKnowledge)
    .where(eq(schema.characterKnowledge.id, id));
}

export async function deleteByCharacterId(
  characterId: string,
  q: DbExecutor = getExecutor(),
): Promise<void> {
  await q
    .delete(schema.characterKnowledge)
    .where(eq(schema.characterKnowledge.characterId, characterId));
}
