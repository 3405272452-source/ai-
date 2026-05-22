import { text, object } from '@server/utils/aiClient';
import { readFile } from 'node:fs/promises';
import z from 'zod';

const CHUNK_SIZE = 8000;
const CHUNK_OVERLAP = 500;

export interface ExtractedEntity {
  name: string;
  type: 'character' | 'faction' | 'location' | 'item' | 'technique' | 'event';
  description: string;
  keyTraits: string[];
  realm?: string;
  affiliations: string[];
}

export interface ExtractedRelation {
  from: string;
  to: string;
  relationType: string;
  description: string;
  intensity: number; // 1-10
}

export interface ExtractedWorldInfo {
  cultivationSystem: string;
  eras: string[];
  mainConflicts: string[];
  powerStructure: string;
  keyLocations: string[];
  taboos: string[];
  styleNotes: string;
}

const entitySchema = z.object({
  name: z.string(),
  type: z.enum(['character', 'faction', 'location', 'item', 'technique', 'event']),
  description: z.string(),
  keyTraits: z.array(z.string()),
  realm: z.string().optional(),
  affiliations: z.array(z.string()),
});

const extractionSchema = z.object({
  entities: z.array(entitySchema),
  relations: z.array(
    z.object({
      from: z.string(),
      to: z.string(),
      relationType: z.string(),
      description: z.string(),
      intensity: z.number().min(1).max(10),
    }),
  ),
  worldInfo: z.object({
    cultivationSystem: z.string(),
    eras: z.array(z.string()),
    mainConflicts: z.array(z.string()),
    powerStructure: z.string(),
    keyLocations: z.array(z.string()),
    taboos: z.array(z.string()),
    styleNotes: z.string(),
  }),
});

export class NovelImportService {
  chunkText(text: string): string[] {
    const chunks: string[] = [];
    let start = 0;
    while (start < text.length) {
      const end = Math.min(start + CHUNK_SIZE, text.length);
      chunks.push(text.slice(start, end));
      start = end - CHUNK_OVERLAP;
    }
    return chunks;
  }

  async readNovelFile(filePath: string): Promise<string> {
    return readFile(filePath, 'utf-8');
  }

  async readNovelFromBuffer(buffer: Buffer): Promise<string> {
    return buffer.toString('utf-8');
  }

  async extractFromChunk(
    chunk: string,
    chunkIndex: number,
    totalChunks: number,
    accumulatedEntities: ExtractedEntity[],
  ): Promise<{
    entities: ExtractedEntity[];
    relations: ExtractedRelation[];
    worldInfo: Partial<ExtractedWorldInfo>;
  }> {
    const knownNames = accumulatedEntities.map((e) => e.name).join('、');

    const systemPrompt = `你是一位修仙小说分析师。你需要从给定的小说片段中提取关键信息。

已知角色/势力: ${knownNames || '（第一批，请尽可能提取所有实体）'}

请提取：
1. 角色/势力/地点/功法/重要物品
2. 角色之间的关系（师徒、仇敌、道侣、同门等）
3. 世界观信息（修炼体系、时代背景、主要矛盾、权力结构）

请以 JSON 格式输出。`;

    const userPrompt = `[第 ${chunkIndex + 1}/${totalChunks} 段]\n\n${chunk}`;

    const result = await object(systemPrompt, userPrompt, {
      schemaName: 'NovelExtraction',
      schemaDescription: '从小说片段中提取角色、关系和世界观信息',
      schema: extractionSchema,
    });

    return result.object;
  }

  async analyzeNovel(text: string): Promise<{
    entities: ExtractedEntity[];
    relations: ExtractedRelation[];
    worldInfo: ExtractedWorldInfo;
  }> {
    const chunks = this.chunkText(text);
    console.info(`Novel chunked into ${chunks.length} segments`);

    const allEntities: Map<string, ExtractedEntity> = new Map();
    const allRelations: ExtractedRelation[] = [];
    let mergedWorldInfo: ExtractedWorldInfo = {
      cultivationSystem: '',
      eras: [],
      mainConflicts: [],
      powerStructure: '',
      keyLocations: [],
      taboos: [],
      styleNotes: '',
    };

    // Limit to 10 chunks for cost control
    const chunksToProcess = chunks.slice(0, 10);

    for (let i = 0; i < chunksToProcess.length; i++) {
      console.info(`Processing chunk ${i + 1}/${chunksToProcess.length}...`);
      const result = await this.extractFromChunk(
        chunksToProcess[i],
        i,
        chunksToProcess.length,
        [...allEntities.values()],
      );

      for (const entity of result.entities) {
        const existing = allEntities.get(entity.name);
        if (existing) {
          existing.keyTraits = [
            ...new Set([...existing.keyTraits, ...entity.keyTraits]),
          ];
          existing.affiliations = [
            ...new Set([...existing.affiliations, ...entity.affiliations]),
          ];
          if (!existing.description || entity.description.length > existing.description.length) {
            existing.description = entity.description;
          }
          if (!existing.realm && entity.realm) {
            existing.realm = entity.realm;
          }
        } else {
          allEntities.set(entity.name, entity);
        }
      }

      for (const rel of result.relations) {
        const isDuplicate = allRelations.some(
          (r) =>
            r.from === rel.from &&
            r.to === rel.to &&
            r.relationType === rel.relationType,
        );
        if (!isDuplicate) {
          allRelations.push(rel);
        }
      }

      if (result.worldInfo) {
        if (result.worldInfo.cultivationSystem && !mergedWorldInfo.cultivationSystem) {
          mergedWorldInfo.cultivationSystem = result.worldInfo.cultivationSystem;
        }
        mergedWorldInfo.eras = [
          ...new Set([...mergedWorldInfo.eras, ...(result.worldInfo.eras ?? [])]),
        ];
        mergedWorldInfo.mainConflicts = [
          ...new Set([...mergedWorldInfo.mainConflicts, ...(result.worldInfo.mainConflicts ?? [])]),
        ];
        if (result.worldInfo.powerStructure && !mergedWorldInfo.powerStructure) {
          mergedWorldInfo.powerStructure = result.worldInfo.powerStructure;
        }
        mergedWorldInfo.keyLocations = [
          ...new Set([...mergedWorldInfo.keyLocations, ...(result.worldInfo.keyLocations ?? [])]),
        ];
        mergedWorldInfo.taboos = [
          ...new Set([...mergedWorldInfo.taboos, ...(result.worldInfo.taboos ?? [])]),
        ];
        if (result.worldInfo.styleNotes && !mergedWorldInfo.styleNotes) {
          mergedWorldInfo.styleNotes = result.worldInfo.styleNotes;
        }
      }
    }

    return {
      entities: [...allEntities.values()],
      relations: allRelations,
      worldInfo: mergedWorldInfo,
    };
  }

  generateWorldTemplate(
    analysis: Awaited<ReturnType<typeof this.analyzeNovel>>,
    novelTitle: string,
  ): {
    name: string;
    cultivationSystem: string;
    initialEra: string;
    factions: string[];
    mainConflict: string;
    styleGuide: string;
    crueltyLevel: number;
    fortuneDensity: number;
    deathRisk: number;
    taboos: string[];
    importedCharacters: { name: string; faction: string; realm: string; role: string }[];
  } {
    const factions = analysis.entities
      .filter((e) => e.type === 'faction')
      .map((e) => e.name);

    const mainChars = analysis.entities
      .filter((e) => e.type === 'character')
      .slice(0, 20);

    const styleGuide = this.detectStyle(analysis.worldInfo.styleNotes);

    return {
      name: `${novelTitle}·演化世界`,
      cultivationSystem:
        analysis.worldInfo.cultivationSystem ||
        '炼气→筑基→金丹→元婴→化神→渡劫',
      initialEra: analysis.worldInfo.eras?.[0] ?? '上古纪元',
      factions: factions.length > 0 ? factions : ['正道联盟', '魔门', '散修'],
      mainConflict:
        analysis.worldInfo.mainConflicts?.[0] ?? '天道无常，万物争渡',
      styleGuide,
      crueltyLevel: styleGuide === '黑暗残酷' ? 8 : 5,
      fortuneDensity: 5,
      deathRisk: styleGuide === '黑暗残酷' ? 8 : 5,
      taboos: analysis.worldInfo.taboos ?? [],
      importedCharacters: mainChars.map((c) => ({
        name: c.name,
        faction: c.affiliations?.[0] ?? '散修',
        realm: c.realm ?? '筑基期',
        role: c.keyTraits.slice(0, 3).join('、'),
      })),
    };
  }

  private detectStyle(styleNotes: string): string {
    const lower = styleNotes.toLowerCase();
    if (/黑暗|残酷|绝望|尸|血|杀|虐/.test(lower)) return '黑暗残酷';
    if (/轻松|搞笑|幽默|诙谐|欢/.test(lower)) return '轻松诙谐';
    if (/史诗|宏大|战争|千年|万界/.test(lower)) return '史诗宏大';
    return '古典仙侠';
  }
}

export const novelImportService = new NovelImportService();
