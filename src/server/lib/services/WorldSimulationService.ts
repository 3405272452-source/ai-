import * as simulationRepo from '@server/lib/repositories/simulationRepository';
import * as worldEventRepo from '@server/lib/repositories/worldEventRepository';
import type { SimulationRecord } from '@server/lib/repositories/simulationRepository';
import type { WorldEventRecord } from '@server/lib/repositories/worldEventRepository';
import { heavenlyDaoService, type MemoryWriteTask } from './HeavenlyDaoService';
import { characterMemoryService } from './CharacterMemoryService';
import { characterCognitionService } from './CharacterCognitionService';
import {
  evaluateEvent,
  generateCandidates,
  filterEventsByRound,
  advanceWorldTime,
  type WorldTemplate,
  type EventResult,
} from '@shared/engine/tiandao';

export interface SimulationConfig {
  userId: string;
  name: string;
  mode: 'template' | 'novel_import';
  worldTemplate: WorldTemplate;
}

export interface AdvanceRoundResult {
  round: number;
  worldTime: string;
  eventsTriggered: number;
  events: WorldEventRecord[];
  narrative: string[];
}

export class WorldSimulationService {
  async createSimulation(config: SimulationConfig): Promise<SimulationRecord> {
    return simulationRepo.create({
      userId: config.userId,
      name: config.name,
      mode: config.mode,
      worldTemplate: config.worldTemplate as unknown as Record<string, unknown>,
    });
  }

  async getSimulation(id: string): Promise<SimulationRecord | undefined> {
    return simulationRepo.findById(id);
  }

  async getActiveSimulation(
    userId: string,
  ): Promise<SimulationRecord | null> {
    return simulationRepo.findActiveByUserId(userId);
  }

  async getUserSimulations(userId: string): Promise<SimulationRecord[]> {
    return simulationRepo.findByUserId(userId);
  }

  async pauseSimulation(id: string): Promise<void> {
    await simulationRepo.updateWorldState(id, { status: 'paused' });
  }

  async resumeSimulation(id: string): Promise<void> {
    await simulationRepo.updateWorldState(id, { status: 'active' });
  }

  async endSimulation(id: string): Promise<void> {
    await simulationRepo.updateWorldState(id, { status: 'ended' });
  }

  async getEvents(
    simulationId: string,
    page?: number,
    pageSize?: number,
  ): Promise<{ items: WorldEventRecord[]; total: number }> {
    return worldEventRepo.findBySimulationIdPaginated(simulationId, {
      page,
      pageSize,
    });
  }

  async getEventsByType(
    simulationId: string,
    eventType: string,
  ): Promise<WorldEventRecord[]> {
    return worldEventRepo.findBySimulationIdAndType(simulationId, eventType);
  }

  async advanceRound(
    simulationId: string,
    characterIds: string[],
  ): Promise<AdvanceRoundResult> {
    const sim = await simulationRepo.findById(simulationId);
    if (!sim) throw new Error('Simulation not found');
    if (sim.status !== 'active')
      throw new Error('Simulation is not active');

    const worldTemplate = sim.worldTemplate as unknown as WorldTemplate;
    const nextRound = sim.currentRound + 1;

    // 1. Generate event candidates and evaluate
    const candidates = generateCandidates(
      simulationId,
      nextRound,
      characterIds,
    );
    const filtered = filterEventsByRound(candidates, nextRound, 3);

    const worldState = {
      simulationId,
      currentWorldTime: sim.currentWorldTime,
      currentRound: nextRound,
      cultivatorCount: characterIds.length,
      recentEvents: [],
      activeConflicts: [],
    };

    const events: WorldEventRecord[] = [];
    const narratives: string[] = [];

    // 2. For each candidate, evaluate and process
    for (const candidate of filtered) {
      const result = evaluateEvent(candidate, worldState);
      if (!result.happened) continue;

      // 3. Build event result
      const eventResult: EventResult = {
        eventType: candidate.eventType,
        participants: candidate.participants,
        objectiveFacts: [
          `${candidate.eventType} 发生在 ${sim.currentWorldTime}`,
          `参与角色: ${candidate.participants.join(', ')}`,
          `最终概率: ${result.finalProbability.toFixed(3)}, 掷骰: ${result.roll.toFixed(3)}`,
        ],
        stateChanges: [],
        success: true,
        details: {
          baseProbability: candidate.baseProbability,
          finalProbability: result.finalProbability,
          roll: result.roll,
          modifiers: result.modifiers,
        },
      };

      // 4. Heavenly Dao narrates
      try {
        const narrative = await heavenlyDaoService.narrate({
          worldTemplate,
          worldStateSummary: `第 ${nextRound} 回合，世界时间 ${sim.currentWorldTime}`,
          worldChronicleRecent: sim.worldChronicle.slice(-1000),
          eventResult,
        });

        narratives.push(narrative.publicNarrative);

        // 5. Write world event
        const eventRecord = await worldEventRepo.create({
          simulationId,
          eventType: candidate.eventType,
          worldTime: sim.currentWorldTime,
          objectiveFacts: eventResult.objectiveFacts,
          publicSummary: narrative.publicNarrative,
          privateSummary: narrative.publicNarrative,
          participants: candidate.participants,
          stateChanges: eventResult.stateChanges,
          memoryWritePlan: narrative.memoryWriteTasks,
          probability: result.finalProbability,
          roll: result.roll,
        });
        events.push(eventRecord);

        // 6. Write memories for each character
        const newMemoryIds: { id: string; content: string }[] = [];
        for (const task of narrative.memoryWriteTasks) {
          if (task.characterId && task.memoryDraft) {
            const mem = await characterMemoryService.writeMemory({
              characterId: task.characterId,
              memoryType: task.memoryType,
              level: 0,
              title: `${candidate.eventType} — ${sim.currentWorldTime}`,
              content: task.memoryDraft,
              importance: task.importance,
              emotionalIntensity: task.emotionalIntensity,
              worldTime: sim.currentWorldTime,
              sourceEventId: eventRecord.id,
              relatedCharacterIds: candidate.participants.filter(
                (p) => p !== task.characterId,
              ),
              tags: [candidate.eventType],
            });
            newMemoryIds.push({ id: mem.id, content: task.memoryDraft });

            // Also write to cognition
            await characterCognitionService.learnFact({
              characterId: task.characterId,
              factId: `event_${eventRecord.id}`,
              factContent: narrative.publicNarrative.slice(0, 500),
              source: 'witnessed',
              secrecy: 0,
              learnedAtWorldTime: sim.currentWorldTime,
              sourceEventId: eventRecord.id,
            });
          }
        }

        // Embed new memories in background
        if (newMemoryIds.length > 0) {
          import('./EmbeddingService').then(({ embeddingService }) =>
            embeddingService.embedAndStoreBatch(newMemoryIds).catch((e) =>
              console.warn('Embedding batch failed (non-fatal):', e.message),
            ),
          );
        }

        // 7. Update chronicle
        const updatedChronicle = sim.worldChronicle
          ? `${sim.worldChronicle}\n- ${narrative.worldChronicleEntry}`
          : `- ${narrative.worldChronicleEntry}`;

        await simulationRepo.updateWorldState(simulationId, {
          worldChronicle: updatedChronicle,
        });
      } catch (err) {
        console.error('Failed to narrate event:', err);
      }
    }

    // 8. Advance world time
    const newWorldTime = advanceWorldTime(sim.currentWorldTime);
    await simulationRepo.updateWorldState(simulationId, {
      currentWorldTime: newWorldTime,
      currentRound: nextRound,
    });

    return {
      round: nextRound,
      worldTime: newWorldTime,
      eventsTriggered: events.length,
      events,
      narrative: narratives,
    };
  }
}

export const worldSimulationService = new WorldSimulationService();
