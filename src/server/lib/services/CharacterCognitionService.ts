import * as knowledgeRepo from '@server/lib/repositories/characterKnowledgeRepository';
import type {
  CharacterKnowledgeRecord,
  CharacterKnowledgeInsert,
} from '@server/lib/repositories/characterKnowledgeRepository';

export type { CharacterKnowledgeRecord, CharacterKnowledgeInsert };

export class CharacterCognitionService {
  async learnFact(data: {
    characterId: string;
    factId: string;
    factContent: string;
    source: string;
    confidence?: number;
    isFalseBelief?: boolean;
    secrecy?: number;
    learnedAtWorldTime?: string;
    sourceEventId?: string;
  }): Promise<CharacterKnowledgeRecord> {
    const row: CharacterKnowledgeInsert = {
      characterId: data.characterId,
      factId: data.factId,
      factContent: data.factContent,
      source: data.source,
      confidence: data.confidence ?? 0.8,
      isFalseBelief: data.isFalseBelief ?? false,
      secrecy: data.secrecy ?? 0,
      learnedAtWorldTime: data.learnedAtWorldTime ?? null,
      sourceEventId: data.sourceEventId ?? null,
    };
    return knowledgeRepo.create(row);
  }

  async learnFactsBatch(
    facts: {
      characterId: string;
      factId: string;
      factContent: string;
      source: string;
      confidence?: number;
      secrecy?: number;
    }[],
  ): Promise<CharacterKnowledgeRecord[]> {
    const results: CharacterKnowledgeRecord[] = [];
    for (const fact of facts) {
      results.push(await this.learnFact(fact));
    }
    return results;
  }

  async whatDoesCharacterKnow(
    characterId: string,
  ): Promise<CharacterKnowledgeRecord[]> {
    return knowledgeRepo.findByCharacterId(characterId);
  }

  async doesCharacterKnow(
    characterId: string,
    factId: string,
  ): Promise<CharacterKnowledgeRecord | undefined> {
    return knowledgeRepo.findByCharacterIdAndFactId(characterId, factId);
  }

  async getKnowledgeBySource(
    characterId: string,
    source: string,
  ): Promise<CharacterKnowledgeRecord[]> {
    return knowledgeRepo.findByCharacterIdAndSource(characterId, source);
  }

  async getFalseBeliefs(
    characterId: string,
  ): Promise<CharacterKnowledgeRecord[]> {
    return knowledgeRepo.findFalseBeliefsByCharacterId(characterId);
  }

  async getVisibleFacts(
    characterId: string,
    requesterCharacterId: string,
  ): Promise<CharacterKnowledgeRecord[]> {
    // A character can see:
    // 1. Their own knowledge
    // 2. Public facts (secrecy = 0) from others
    const allKnowledge =
      await knowledgeRepo.findByCharacterId(characterId);

    return allKnowledge.filter((k) => {
      if (k.secrecy === 0) return true;
      if (characterId === requesterCharacterId) return true;
      return false;
    });
  }

  buildKnowledgeContext(
    knowledge: CharacterKnowledgeRecord[],
    maxChars: number = 2000,
  ): string {
    const lines: string[] = [];
    let total = 0;

    for (const k of knowledge) {
      const line = `[${k.source}] ${k.factContent}${k.isFalseBelief ? ' (可能有误)' : ''}`;
      if (total + line.length > maxChars) break;
      lines.push(line);
      total += line.length;
    }

    return lines.join('\n');
  }

  async removeKnowledge(id: string): Promise<void> {
    await knowledgeRepo.deleteById(id);
  }

  async clearCharacterKnowledge(characterId: string): Promise<void> {
    await knowledgeRepo.deleteByCharacterId(characterId);
  }
}

export const characterCognitionService = new CharacterCognitionService();
