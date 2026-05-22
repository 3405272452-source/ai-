import type { EventCandidate, ProbabilityResult, WorldState } from './types';

export function evaluateEvent(
  candidate: EventCandidate,
  worldState: WorldState,
): ProbabilityResult {
  let prob = candidate.baseProbability;
  const modifiers: { name: string; value: number }[] = [];

  // Modifier 1: realm differential (simplified — MVP uses cultivator count as proxy)
  const realmMod = calculateRealmModifier(candidate, worldState);
  modifiers.push({ name: '境界修正', value: realmMod });
  prob += realmMod;

  // Modifier 2: random noise (-0.1 ~ +0.1)
  const noise = (Math.random() - 0.5) * 0.2;
  modifiers.push({ name: '天意扰动', value: noise });
  prob += noise;

  prob = Math.max(0.01, Math.min(0.99, prob));

  const roll = Math.random();
  return {
    happened: roll < prob,
    finalProbability: prob,
    roll,
    modifiers,
  };
}

function calculateRealmModifier(
  _candidate: EventCandidate,
  worldState: WorldState,
): number {
  // MVP: slight positive bias based on world activity level
  if (worldState.cultivatorCount >= 5) return 0.05;
  if (worldState.cultivatorCount >= 3) return 0.02;
  return 0;
}

export const EVENT_TYPE_BASE_PROBABILITIES: Record<string, number> = {
  random_encounter: 0.3,
  resource_discovery: 0.2,
  conflict: 0.15,
  breakthrough_attempt: 0.1,
  rumor_spread: 0.25,
  sect_event: 0.1,
  betrayal: 0.05,
};
