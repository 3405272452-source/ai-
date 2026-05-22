export interface WorldTemplate {
  name: string;
  cultivationSystem: string;
  initialEra: string;
  factions: string[];
  mainConflict: string;
  styleGuide: string;
  crueltyLevel: number; // 1-10
  fortuneDensity: number; // 1-10
  deathRisk: number; // 1-10
  taboos: string[];
}

export interface EventCandidate {
  eventType: string;
  baseProbability: number;
  participants: string[];
  context: Record<string, unknown>;
}

export interface ProbabilityResult {
  happened: boolean;
  finalProbability: number;
  roll: number;
  modifiers: { name: string; value: number }[];
}

export interface WorldState {
  simulationId: string;
  currentWorldTime: string;
  currentRound: number;
  cultivatorCount: number;
  recentEvents: string[];
  activeConflicts: string[];
}

export interface EventResult {
  eventType: string;
  participants: string[];
  objectiveFacts: string[];
  stateChanges: { target: string; field: string; delta: unknown }[];
  success: boolean;
  details: Record<string, unknown>;
}

export interface SceneContext {
  tags: string[];
  presentCharacters: string[];
  worldTime: string;
  location: string;
  query?: string;
}

export interface MemoryRecallContext {
  characterId: string;
  scene: SceneContext;
}

export interface TieredMemoryLoad {
  layer1: string; // identity + current scene + recent 5 memories
  layer2: string; // top-10 related memories by recall score
  layer3: string; // top-3 L0 detailed memories
  layer4: string; // L3+L4 life impact + secrets
  totalCharCount: number;
}

export const MEMORY_CAPACITY = 750_000;

export const MEMORY_LEVEL_BUDGETS: Record<number, number> = {
  0: 500_000, // L0: raw fragments
  1: 115_000, // L1: event summaries
  2: 100_000, // L2: phase summaries
  3: 25_000, // L3: life summaries
  4: 5_000, // L4: personality traces
};

export function worldTimeDistance(a: string | null | undefined, b: string | null | undefined): number {
  if (!a || !b) return Infinity;
  const numA = parseInt(a.replace(/\D/g, ''), 10) || 0;
  const numB = parseInt(b.replace(/\D/g, ''), 10) || 0;
  return Math.abs(numA - numB);
}
