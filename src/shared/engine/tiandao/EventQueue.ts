import type { EventCandidate } from './types';
import { EVENT_TYPE_BASE_PROBABILITIES } from './ProbabilityEngine';

export function generateCandidates(
  simulationId: string,
  round: number,
  characterIds: string[],
): EventCandidate[] {
  const candidates: EventCandidate[] = [];

  for (const [eventType, baseProbability] of Object.entries(
    EVENT_TYPE_BASE_PROBABILITIES,
  )) {
    // Pick 1-2 random characters as participants
    const participantCount = Math.min(
      1 + Math.floor(Math.random() * 2),
      characterIds.length,
    );
    const shuffled = [...characterIds].sort(() => Math.random() - 0.5);
    const participants = shuffled.slice(0, participantCount);

    candidates.push({
      eventType,
      baseProbability,
      participants,
      context: { simulationId, round },
    });
  }

  return candidates;
}

export function filterEventsByRound(
  candidates: EventCandidate[],
  round: number,
  maxEvents: number = 2,
): EventCandidate[] {
  // breakthrough_attempt only triggers on special rounds
  const filtered = candidates.filter((c) => {
    if (c.eventType === 'breakthrough_attempt') {
      return round % 5 === 0; // every 5 rounds
    }
    if (c.eventType === 'betrayal') {
      return round > 10; // only after world has developed
    }
    return true;
  });

  // Shuffle and pick maxEvents
  const shuffled = filtered.sort(() => Math.random() - 0.5);
  return shuffled.slice(0, Math.min(maxEvents, shuffled.length));
}
