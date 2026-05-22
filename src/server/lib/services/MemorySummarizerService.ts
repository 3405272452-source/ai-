import { characterMemoryService } from './CharacterMemoryService';
import type { CharacterMemoryRecord } from '@server/lib/repositories/memoryRepository';
import { renderPrompt } from '@server/lib/prompts';
import { text } from '@server/utils/aiClient';
import { jsonrepair } from 'jsonrepair';
import { MEMORY_CAPACITY, worldTimeDistance } from '@shared/engine/tiandao';

interface SummarizeRule {
  fromLevel: number;
  toLevel: number;
  trigger: (memory: CharacterMemoryRecord, currentWorldTime: string) => boolean;
}

const SUMMARIZE_RULES: SummarizeRule[] = [
  {
    fromLevel: 0,
    toLevel: 1,
    trigger: (m, currentWorldTime) =>
      m.recallCount < 2 &&
      worldTimeDistance(m.worldTime, currentWorldTime) > 30 &&
      m.importance < 0.6,
  },
  {
    fromLevel: 1,
    toLevel: 2,
    trigger: (m, currentWorldTime) =>
      m.recallCount < 3 &&
      worldTimeDistance(m.worldTime, currentWorldTime) > 100 &&
      m.importance < 0.5,
  },
  {
    fromLevel: 2,
    toLevel: 3,
    trigger: (m, currentWorldTime) =>
      m.recallCount < 2 &&
      worldTimeDistance(m.worldTime, currentWorldTime) > 500 &&
      m.importance < 0.4,
  },
  {
    fromLevel: 3,
    toLevel: 4,
    trigger: (m, currentWorldTime) =>
      m.recallCount < 1 &&
      worldTimeDistance(m.worldTime, currentWorldTime) > 1000,
  },
];

const COMPRESSION_EXCEPTIONS = {
  alwaysKeepL0: (m: CharacterMemoryRecord) => m.importance >= 0.9,
  keepAtLeastL1: (m: CharacterMemoryRecord) =>
    m.emotionalIntensity >= 0.8 ||
    m.secrecy >= 2 ||
    m.recallCount >= 10,
};

export class MemorySummarizerService {
  async findMemoriesToCompress(
    characterId: string,
    currentWorldTime: string,
  ): Promise<CharacterMemoryRecord[]> {
    const all = await characterMemoryService.getMemoriesByCharacter(characterId);
    const toCompress: CharacterMemoryRecord[] = [];

    for (const memory of all) {
      if (memory.memoryType === 'identity') continue; // never compress identity
      if (memory.level >= 4) continue; // already L4, can't compress further

      // Check exceptions
      if (memory.level === 0 && COMPRESSION_EXCEPTIONS.alwaysKeepL0(memory))
        continue;
      if (COMPRESSION_EXCEPTIONS.keepAtLeastL1(memory) && memory.level <= 1)
        continue;

      // Check rules for this level
      const rule = SUMMARIZE_RULES.find((r) => r.fromLevel === memory.level);
      if (rule && rule.trigger(memory, currentWorldTime)) {
        toCompress.push(memory);
      }
    }

    // If over capacity, force compress lowest priority
    const totalLen =
      await characterMemoryService.getTotalContentLength(characterId);
    if (totalLen > MEMORY_CAPACITY) {
      const overCapacityMemories = all
        .filter(
          (m) =>
            m.memoryType !== 'identity' &&
            m.level < 4 &&
            !toCompress.includes(m) &&
            !(m.level === 0 && COMPRESSION_EXCEPTIONS.alwaysKeepL0(m)),
        )
        .sort((a, b) => a.importance - b.importance);

      const extraNeeded = overCapacityMemories.slice(
        0,
        Math.ceil((totalLen - MEMORY_CAPACITY) / 5000),
      );
      toCompress.push(...extraNeeded);
    }

    return toCompress;
  }

  async compressMemory(
    memory: CharacterMemoryRecord,
    currentWorldTime: string,
  ): Promise<CharacterMemoryRecord> {
    const rule = SUMMARIZE_RULES.find((r) => r.fromLevel === memory.level);
    const toLevel = rule ? rule.toLevel : memory.level + 1;
    const newLevel = Math.min(toLevel, 4);

    // Group same-level memories from same period for batch compression
    const siblings =
      await characterMemoryService.getMemoriesByLevel(
        memory.characterId,
        memory.level,
      );

    const relatedSiblings = siblings
      .filter(
        (s) =>
          s.id !== memory.id &&
          s.memoryType === memory.memoryType &&
          worldTimeDistance(s.worldTime, memory.worldTime) < 30,
      )
      .slice(0, 4);

    const memoriesToMerge = [memory, ...relatedSiblings];
    const memoriesJson = memoriesToMerge.map((m) => ({
      title: m.title,
      content: m.content,
      importance: m.importance,
      emotionalIntensity: m.emotionalIntensity,
    }));

    const { system, user } = renderPrompt('memory-summarize', {
      fromLevel: `L${memory.level}`,
      toLevel: `L${newLevel}`,
      memories: JSON.stringify(memoriesJson, null, 2),
    });

    try {
      const res = await text(system, user, true); // use fast model
      const raw = res.text.trim();
      const result = JSON.parse(jsonrepair(raw)) as {
        title: string;
        content: string;
        preservedNames: string[];
        emotionalTone: string;
      };

      // Update the primary memory to new level
      const updated = await characterMemoryService.updateMemory(
        memory.id,
        {
          level: newLevel,
          title: result.title || memory.title,
          content: result.content || memory.content,
          contentLength: (result.content || memory.content).length,
          clarity: memory.clarity * 0.8,
          confidence: memory.confidence * 0.9,
        },
      );

      // Delete merged siblings (their content is now in the primary)
      for (const sibling of relatedSiblings) {
        await characterMemoryService.deleteMemory(sibling.id);
      }

      return updated!;
    } catch (err) {
      console.error('Memory compression failed:', err);
      // Fallback: simple mechanical compression
      const updated = await characterMemoryService.updateMemory(memory.id, {
        level: newLevel,
        clarity: memory.clarity * 0.7,
        confidence: memory.confidence * 0.8,
        contentLength: Math.floor(memory.contentLength / 2),
      });
      return updated!;
    }
  }

  async runCompressionCycle(
    characterId: string,
    currentWorldTime: string,
  ): Promise<{
    compressed: number;
    remainingTotalChars: number;
  }> {
    const toCompress = await this.findMemoriesToCompress(
      characterId,
      currentWorldTime,
    );

    let compressed = 0;
    for (const memory of toCompress) {
      try {
        await this.compressMemory(memory, currentWorldTime);
        compressed++;
      } catch (err) {
        console.error(`Failed to compress memory ${memory.id}:`, err);
      }
    }

    const remaining =
      await characterMemoryService.getTotalContentLength(characterId);

    return { compressed, remainingTotalChars: remaining };
  }

  async getMemoryLevelDistribution(
    characterId: string,
  ): Promise<Record<number, { count: number; totalChars: number }>> {
    const all = await characterMemoryService.getMemoriesByCharacter(characterId);
    const dist: Record<number, { count: number; totalChars: number }> = {
      0: { count: 0, totalChars: 0 },
      1: { count: 0, totalChars: 0 },
      2: { count: 0, totalChars: 0 },
      3: { count: 0, totalChars: 0 },
      4: { count: 0, totalChars: 0 },
    };

    for (const m of all) {
      if (dist[m.level]) {
        dist[m.level].count++;
        dist[m.level].totalChars += m.contentLength;
      }
    }

    return dist;
  }
}

export const memorySummarizerService = new MemorySummarizerService();
