import * as memoryRepo from '@server/lib/repositories/memoryRepository';
import type {
  CharacterMemoryRecord,
  CharacterMemoryInsert,
} from '@server/lib/repositories/memoryRepository';
import {
  MEMORY_CAPACITY,
  worldTimeDistance,
  type SceneContext,
  type TieredMemoryLoad,
} from '@shared/engine/tiandao';

export type { CharacterMemoryRecord, CharacterMemoryInsert };

export interface RecallResult {
  memory: CharacterMemoryRecord;
  score: number;
}

export class CharacterMemoryService {
  async writeMemory(data: {
    characterId: string;
    memoryType: string;
    level: number;
    title: string;
    content: string;
    importance?: number;
    emotionalIntensity?: number;
    secrecy?: number;
    worldTime?: string;
    sourceEventId?: string;
    relatedCharacterIds?: string[];
    relatedLocationIds?: string[];
    tags?: string[];
  }): Promise<CharacterMemoryRecord> {
    const contentLength = data.content.length;
    const row: CharacterMemoryInsert = {
      characterId: data.characterId,
      memoryType: data.memoryType,
      level: data.level,
      title: data.title,
      content: data.content,
      contentLength,
      importance: data.importance ?? 0.5,
      emotionalIntensity: data.emotionalIntensity ?? 0,
      recallCount: 0,
      clarity: 1.0,
      confidence: 1.0,
      secrecy: data.secrecy ?? 0,
      worldTime: data.worldTime ?? null,
      sourceEventId: data.sourceEventId ?? null,
      relatedCharacterIds: data.relatedCharacterIds ?? [],
      relatedLocationIds: data.relatedLocationIds ?? [],
      tags: data.tags ?? [],
    };
    return memoryRepo.create(row);
  }

  async writeIdentityMemory(
    characterId: string,
    identityContent: string,
  ): Promise<CharacterMemoryRecord> {
    return this.writeMemory({
      characterId,
      memoryType: 'identity',
      level: 4,
      title: '身份核心',
      content: identityContent,
      importance: 1.0,
      emotionalIntensity: 1.0,
      secrecy: 1,
    });
  }

  async getMemoriesByCharacter(
    characterId: string,
  ): Promise<CharacterMemoryRecord[]> {
    return memoryRepo.findByCharacterId(characterId);
  }

  async getMemoriesByType(
    characterId: string,
    memoryType: string,
  ): Promise<CharacterMemoryRecord[]> {
    return memoryRepo.findByCharacterIdAndType(characterId, memoryType);
  }

  async getMemoriesByLevel(
    characterId: string,
    level: number,
  ): Promise<CharacterMemoryRecord[]> {
    return memoryRepo.findByCharacterIdAndLevel(characterId, level);
  }

  async getMemoriesByEvent(
    sourceEventId: string,
  ): Promise<CharacterMemoryRecord[]> {
    return memoryRepo.findBySourceEventId(sourceEventId);
  }

  async recallMemory(id: string): Promise<void> {
    await memoryRepo.updateRecallCount(id);
  }

  async getTotalContentLength(characterId: string): Promise<number> {
    return memoryRepo.sumContentLengthByCharacterId(characterId);
  }

  async getMemoryCount(characterId: string): Promise<number> {
    return memoryRepo.countByCharacterId(characterId);
  }

  async isOverCapacity(characterId: string): Promise<boolean> {
    const total = await this.getTotalContentLength(characterId);
    return total > MEMORY_CAPACITY;
  }

  async getCapacityUsage(characterId: string): Promise<{
    total: number;
    limit: number;
    ratio: number;
  }> {
    const total = await this.getTotalContentLength(characterId);
    return {
      total,
      limit: MEMORY_CAPACITY,
      ratio: total / MEMORY_CAPACITY,
    };
  }

  calculateRecallScore(
    memory: CharacterMemoryRecord,
    context: SceneContext,
  ): number {
    const relevance = this.tagOverlap(
      (memory.tags as string[]) ?? [],
      context.tags ?? [],
    );
    const characterMatch = this.characterOverlap(
      (memory.relatedCharacterIds as string[]) ?? [],
      context.presentCharacters ?? [],
    );
    const recency =
      1 /
      (1 + worldTimeDistance(memory.worldTime, context.worldTime) / 100);

    return (
      relevance * 0.3 +
      characterMatch * 0.2 +
      memory.importance * 0.15 +
      memory.emotionalIntensity * 0.1 +
      Math.min(memory.recallCount / 10, 1) * 0.1 +
      recency * 0.15
    );
  }

  async retrieveRelevantMemories(
    characterId: string,
    context: SceneContext,
    topN: number = 10,
  ): Promise<RecallResult[]> {
    const queryText = context.query ?? context.tags?.join(' ') ?? '';
    if (!queryText || queryText.length < 3) {
      return this.retrieveRelevantMemoriesKeyword(characterId, context, topN);
    }
    return this.retrieveRelevantMemoriesHybrid(characterId, context, queryText, topN);
  }

  async retrieveRelevantMemoriesKeyword(
    characterId: string,
    context: SceneContext,
    topN: number = 10,
  ): Promise<RecallResult[]> {
    const all = await this.getMemoriesByCharacter(characterId);
    const scored = all.map((memory) => ({
      memory,
      score: this.calculateRecallScore(memory, context),
    }));
    scored.sort((a, b) => b.score - a.score);
    return scored.slice(0, topN);
  }

  async retrieveRelevantMemoriesHybrid(
    characterId: string,
    context: SceneContext,
    queryText: string,
    topN: number = 10,
    vectorWeight: number = 0.4,
  ): Promise<RecallResult[]> {
    try {
      const { embeddingService } = await import('./EmbeddingService');
      const queryEmbedding = await embeddingService.embedQuery(queryText);

      const vectorResults = await memoryRepo.findSimilarByEmbedding(
        characterId,
        queryEmbedding,
        Math.ceil(topN * 3),
        0.3,
      );

      const relevantIds = new Set(vectorResults.map((r) => r.memory.id));
      const all = await this.getMemoriesByCharacter(characterId);

      const scored = all.map((memory) => {
        const keywordScore = this.calculateRecallScore(memory, context);
        const vectorHit = vectorResults.find((r) => r.memory.id === memory.id);
        const vectorScore = vectorHit ? vectorHit.similarity : 0;

        const hybridScore =
          keywordScore * (1 - vectorWeight) + vectorScore * vectorWeight;
        return { memory, score: hybridScore };
      });

      scored.sort((a, b) => b.score - a.score);
      return scored.slice(0, topN);
    } catch {
      return this.retrieveRelevantMemoriesKeyword(characterId, context, topN);
    }
  }

  async loadTieredMemories(
    characterId: string,
    context: SceneContext,
  ): Promise<TieredMemoryLoad> {
    const identity = await this.getMemoriesByType(characterId, 'identity');
    const all = await this.getMemoriesByCharacter(characterId);
    const scored = all
      .filter((m) => m.memoryType !== 'identity')
      .map((memory) => ({
        memory,
        score: this.calculateRecallScore(memory, context),
      }))
      .sort((a, b) => b.score - a.score);

    const recent = all
      .filter((m) => m.memoryType !== 'identity')
      .sort(
        (a, b) =>
          new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
      )
      .slice(0, 5);

    const top10 = scored.slice(0, 10);
    const l0Detailed = scored
      .filter((r) => r.memory.level === 0)
      .slice(0, 3);
    const l3l4 = all.filter((m) => m.level >= 3 && m.memoryType !== 'identity');
    const secrets = all.filter((m) => m.secrecy >= 2);

    const layer1 = [
      ...identity.map((m) => m.content),
      `当前场景: ${context.location ?? '未知'} — ${context.worldTime}`,
      ...recent.map(
        (m) =>
          `[${m.memoryType}][L${m.level}] ${m.title}: ${m.content.slice(0, 200)}`,
      ),
    ].join('\n');

    const layer2 = top10
      .map(
        (r) =>
          `[${r.memory.type}][L${r.memory.level}] ${r.memory.title}: ${r.memory.content.slice(0, 300)}`,
      )
      .join('\n---\n');

    const layer3 = l0Detailed
      .map((r) => `[详细记忆] ${r.memory.title}:\n${r.memory.content}`)
      .join('\n===\n');

    const layer4 = [...l3l4, ...secrets]
      .map((m) => `[${m.memoryType}][L${m.level}] ${m.title}: ${m.content}`)
      .join('\n---\n');

    const totalCharCount =
      layer1.length + layer2.length + layer3.length + layer4.length;

    return { layer1, layer2, layer3, layer4, totalCharCount };
  }

  async updateMemory(
    id: string,
    updates: Partial<CharacterMemoryInsert>,
  ): Promise<CharacterMemoryRecord | undefined> {
    return memoryRepo.updateById(id, updates);
  }

  async deleteMemory(id: string): Promise<void> {
    return memoryRepo.deleteById(id);
  }

  private tagOverlap(a: string[], b: string[]): number {
    if (!a.length || !b.length) return 0;
    const setB = new Set(b.map((t) => t.toLowerCase()));
    const overlap = a.filter((t) => setB.has(t.toLowerCase())).length;
    return overlap / Math.max(a.length, b.length);
  }

  private characterOverlap(a: string[], b: string[]): number {
    if (!a.length || !b.length) return 0;
    const setB = new Set(b);
    const overlap = a.filter((id) => setB.has(id)).length;
    return overlap / Math.max(a.length, b.length);
  }
}

export const characterMemoryService = new CharacterMemoryService();
