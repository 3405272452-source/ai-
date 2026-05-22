import { renderPrompt } from '@server/lib/prompts';
import { text } from '@server/utils/aiClient';
import { jsonrepair } from 'jsonrepair';
import type { EventResult } from '@shared/engine/tiandao';

interface NarrateInput {
  worldTemplate: {
    name: string;
    styleGuide: string;
  };
  worldStateSummary: string;
  worldChronicleRecent: string;
  eventResult: EventResult;
}

interface NarrateOutput {
  publicNarrative: string;
  worldChronicleEntry: string;
  memoryWriteTasks: MemoryWriteTask[];
  nextEventHooks: string[];
}

export interface MemoryWriteTask {
  characterId: string;
  memoryDraft: string;
  memoryType: string;
  importance: number;
  emotionalIntensity: number;
}

export class HeavenlyDaoService {
  async narrate(input: NarrateInput): Promise<NarrateOutput> {
    const { system, user } = renderPrompt('heavenly-dao-narrate', {
      styleGuide: input.worldTemplate.styleGuide,
      worldStateSummary: input.worldStateSummary,
      worldChronicleRecent: input.worldChronicleRecent || '暂无近期大事记',
      eventResultJson: JSON.stringify(input.eventResult, null, 2),
    });

    const res = await text(system, user);
    const raw = res.text.trim();

    try {
      return JSON.parse(raw) as NarrateOutput;
    } catch {
      const repaired = jsonrepair(raw);
      return JSON.parse(repaired) as NarrateOutput;
    }
  }

  async appendChronicle(
    existingChronicle: string,
    newEntry: string,
  ): Promise<string> {
    const trimmed = existingChronicle.trim();
    const entry = `- ${newEntry}`;
    if (!trimmed) return entry;
    return `${trimmed}\n${entry}`;
  }
}

export const heavenlyDaoService = new HeavenlyDaoService();
