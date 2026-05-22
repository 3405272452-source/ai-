import { renderPrompt } from '@server/lib/prompts';
import { text } from '@server/utils/aiClient';
import { jsonrepair } from 'jsonrepair';
import { characterMemoryService } from './CharacterMemoryService';
import { characterCognitionService } from './CharacterCognitionService';
import type { CharacterMemoryRecord } from '@server/lib/repositories/memoryRepository';
import type { CharacterKnowledgeRecord } from '@server/lib/repositories/characterKnowledgeRepository';

interface CharacterIdentity {
  name: string;
  realm: string;
  personality: string;
  background: string;
  origin: string;
}

interface Scene {
  description: string;
  worldTime: string;
  location: string;
}

interface CharacterPlayInput {
  identity: CharacterIdentity;
  scene: Scene;
  knowledge: CharacterKnowledgeRecord[];
  relationships: string[];
  goals: string;
}

interface CharacterPlayOutput {
  innerThought: string;
  speech: string;
  actionIntent: string;
  emotionChange: string;
  memoryWriteSuggestion: string;
}

export class CharacterAIService {
  async playCharacter(input: CharacterPlayInput): Promise<CharacterPlayOutput> {
    const identity = [
      `姓名：${input.identity.name}`,
      `境界：${input.identity.realm}`,
      `性格：${input.identity.personality || '未描述'}`,
      `出身：${input.identity.origin || '未知'}`,
      `背景：${input.identity.background || '未描述'}`,
    ].join('\n');

    const scene = [
      `场景：${input.scene.description}`,
      `时间：${input.scene.worldTime}`,
      `地点：${input.scene.location}`,
    ].join('\n');

    const visibleFacts = input.knowledge.length
      ? characterCognitionService.buildKnowledgeContext(input.knowledge)
      : '你目前对当前处境一无所知';

    const relationships = input.relationships.length
      ? input.relationships.join('\n')
      : '你对在场人物尚无特殊印象';

    const { system, user } = renderPrompt('character-ai-play', {
      identity,
      scene,
      visibleFacts,
      state: `境界 ${input.identity.realm}`,
      goals: input.goals || '存活并追求大道',
      relationships,
      retrievedMemories: '暂无特别相关的记忆',
    });

    const res = await text(system, user);
    const raw = res.text.trim();

    try {
      return JSON.parse(raw) as CharacterPlayOutput;
    } catch {
      const repaired = jsonrepair(raw);
      return JSON.parse(repaired) as CharacterPlayOutput;
    }
  }

  async playDialogue(
    characterId: string,
    identity: CharacterIdentity,
    scene: Scene,
    goals: string,
    relatedMemories: CharacterMemoryRecord[],
    knowledge: CharacterKnowledgeRecord[],
    relationships: string[],
  ): Promise<CharacterPlayOutput> {
    const memoriesText = relatedMemories
      .map((m) => `[${m.memoryType}][L${m.level}] ${m.title}: ${m.content.slice(0, 300)}`)
      .join('\n---\n');

    const identityText = [
      `姓名：${identity.name}`,
      `境界：${identity.realm}`,
      `性格：${identity.personality || '未描述'}`,
      `出身：${identity.origin || '未知'}`,
      `背景：${identity.background || '未描述'}`,
    ].join('\n');

    const sceneText = [
      `场景：${scene.description}`,
      `时间：${scene.worldTime}`,
      `地点：${scene.location}`,
    ].join('\n');

    const visibleFacts = knowledge.length
      ? characterCognitionService.buildKnowledgeContext(knowledge)
      : '你目前对当前处境一无所知';

    const relText = relationships.length
      ? relationships.join('\n')
      : '你对在场人物尚无特殊印象';

    const { system, user } = renderPrompt('character-ai-play', {
      identity: identityText,
      scene: sceneText,
      visibleFacts,
      state: `境界 ${identity.realm}`,
      goals: goals || '存活并追求大道',
      relationships: relText,
      retrievedMemories: memoriesText || '暂无特别相关的记忆',
    });

    const res = await text(system, user);
    const raw = res.text.trim();

    try {
      const output = JSON.parse(raw) as CharacterPlayOutput;
      // Record what was said as a new memory
      if (output.memoryWriteSuggestion) {
        await characterMemoryService.writeMemory({
          characterId,
          memoryType: 'episodic',
          level: 0,
          title: `对话记忆 — ${scene.worldTime}`,
          content: output.memoryWriteSuggestion,
          importance: 0.5,
          worldTime: scene.worldTime,
          tags: ['dialogue'],
        });
      }
      return output;
    } catch {
      const repaired = jsonrepair(raw);
      return JSON.parse(repaired) as CharacterPlayOutput;
    }
  }
}

export const characterAIService = new CharacterAIService();
