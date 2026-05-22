import { requireUser } from '@server/lib/hono/middleware';
import type { AppEnv } from '@server/lib/hono/types';
import { worldSimulationService } from '@server/lib/services/WorldSimulationService';
import { characterMemoryService } from '@server/lib/services/CharacterMemoryService';
import { characterCognitionService } from '@server/lib/services/CharacterCognitionService';
import { memorySummarizerService } from '@server/lib/services/MemorySummarizerService';
import { characterAIService } from '@server/lib/services/CharacterAIService';
import { getExecutor } from '@server/lib/drizzle/db';
import { cultivators } from '@server/lib/drizzle/schema';
import { eq } from 'drizzle-orm';
import { Hono } from 'hono';
import { z } from 'zod';

const router = new Hono<AppEnv>();

// List user's simulations
router.get('/', requireUser(), async (c) => {
  const user = c.get('user')!;
  const simulations = await worldSimulationService.getUserSimulations(user.id);
  return c.json({ success: true, data: simulations });
});

// Create new simulation
const createSchema = z.object({
  name: z.string().min(1).max(200),
  mode: z.enum(['template', 'novel_import']),
  worldTemplate: z.object({
    name: z.string().min(1),
    cultivationSystem: z.string(),
    initialEra: z.string(),
    factions: z.array(z.string()),
    mainConflict: z.string(),
    styleGuide: z.string(),
    crueltyLevel: z.number().min(1).max(10),
    fortuneDensity: z.number().min(1).max(10),
    deathRisk: z.number().min(1).max(10),
    taboos: z.array(z.string()),
  }),
});

router.post('/', requireUser(), async (c) => {
  const user = c.get('user')!;
  const body = createSchema.parse(await c.req.json());

  const sim = await worldSimulationService.createSimulation({
    userId: user.id,
    name: body.name,
    mode: body.mode,
    worldTemplate: body.worldTemplate,
  });

  return c.json({ success: true, data: sim }, 201);
});

// Get simulation detail
router.get('/:id', requireUser(), async (c) => {
  const id = c.req.param('id');
  const sim = await worldSimulationService.getSimulation(id);

  if (!sim) {
    return c.json({ success: false, error: '模拟不存在' }, 404);
  }

  return c.json({ success: true, data: sim });
});

// Pause simulation
router.post('/:id/pause', requireUser(), async (c) => {
  const id = c.req.param('id');
  await worldSimulationService.pauseSimulation(id);
  return c.json({ success: true });
});

// Resume simulation
router.post('/:id/resume', requireUser(), async (c) => {
  const id = c.req.param('id');
  await worldSimulationService.resumeSimulation(id);
  return c.json({ success: true });
});

// End simulation
router.post('/:id/end', requireUser(), async (c) => {
  const id = c.req.param('id');
  await worldSimulationService.endSimulation(id);
  return c.json({ success: true });
});

// Get simulation events
router.get('/:id/events', requireUser(), async (c) => {
  const id = c.req.param('id');
  const page = parseInt(c.req.query('page') ?? '1', 10);
  const pageSize = parseInt(c.req.query('pageSize') ?? '20', 10);
  const result = await worldSimulationService.getEvents(id, page, pageSize);
  return c.json({ success: true, data: result });
});

// Advance round
router.post('/:id/advance', requireUser(), async (c) => {
  const id = c.req.param('id');

  // Get all characters for this simulation (initially from cultivators pool)
  const q = getExecutor();
  const allCharacters = await q
    .select({ id: cultivators.id })
    .from(cultivators)
    .where(eq(cultivators.status, 'active'))
    .limit(20);

  const characterIds = allCharacters.map((c) => c.id);

  try {
    const result = await worldSimulationService.advanceRound(id, characterIds);
    return c.json({ success: true, data: result });
  } catch (err) {
    return c.json(
      {
        success: false,
        error: err instanceof Error ? err.message : '推进失败',
      },
      400,
    );
  }
});

// Get character memories
router.get('/:id/characters/:characterId/memories', requireUser(), async (c) => {
  const characterId = c.req.param('characterId');
  const memories =
    await characterMemoryService.getMemoriesByCharacter(characterId);
  const capacity = await characterMemoryService.getCapacityUsage(characterId);
  return c.json({
    success: true,
    data: { memories, capacity },
  });
});

// Get character knowledge
router.get('/:id/characters/:characterId/knowledge', requireUser(), async (c) => {
  const characterId = c.req.param('characterId');
  const knowledge =
    await characterCognitionService.whatDoesCharacterKnow(characterId);
  return c.json({ success: true, data: knowledge });
});

// Get character relations
router.get('/:id/characters/:characterId/relations', requireUser(), async (c) => {
  const characterId = c.req.param('characterId');
  const { findByCharacterId } = await import(
    '@server/lib/repositories/characterRelationRepository'
  );
  const relations = await findByCharacterId(characterId);
  return c.json({ success: true, data: relations });
});

// Talk to character
const talkSchema = z.object({
  message: z.string().min(1).max(2000),
});

router.post('/:id/characters/:characterId/talk', requireUser(), async (c) => {
  const simId = c.req.param('id');
  const characterId = c.req.param('characterId');

  const sim = await worldSimulationService.getSimulation(simId);
  if (!sim) {
    return c.json({ success: false, error: '模拟不存在' }, 404);
  }

  const q = getExecutor();
  const [cultivator] = await q
    .select()
    .from(cultivators)
    .where(eq(cultivators.id, characterId))
    .limit(1);

  if (!cultivator) {
    return c.json({ success: false, error: '角色不存在' }, 404);
  }

  const body = talkSchema.parse(await c.req.json());

  // Retrieve relevant memories
  const context = {
    tags: body.message.split(/\s+/),
    presentCharacters: [],
    worldTime: sim.currentWorldTime,
    location: '未知',
  };
  const relevant =
    await characterMemoryService.retrieveRelevantMemories(characterId, context);

  const knowledge =
    await characterCognitionService.whatDoesCharacterKnow(characterId);

  const { findByCharacterId } = await import(
    '@server/lib/repositories/characterRelationRepository'
  );
  const relations = await findByCharacterId(characterId);
  const relationshipTexts = relations.map(
    (r) =>
      `[${r.relationLabel ?? '关系'}] 信任:${r.trust} 好感:${r.favorability} 恐惧:${r.fear}`,
  );

  const result = await characterAIService.playDialogue(
    characterId,
    {
      name: cultivator.name,
      realm: cultivator.realm,
      personality: cultivator.personality ?? '',
      background: cultivator.background ?? '',
      origin: cultivator.origin ?? '',
    },
    {
      description: body.message,
      worldTime: sim.currentWorldTime,
      location: '当前场景',
    },
    '与来访者对话',
    relevant.map((r) => r.memory),
    knowledge,
    relationshipTexts,
  );

  return c.json({ success: true, data: result });
});

// Run compression for a character
router.post('/:id/characters/:characterId/compress', requireUser(), async (c) => {
  const simId = c.req.param('id');
  const characterId = c.req.param('characterId');

  const sim = await worldSimulationService.getSimulation(simId);
  if (!sim) {
    return c.json({ success: false, error: '模拟不存在' }, 404);
  }

  const result = await memorySummarizerService.runCompressionCycle(
    characterId,
    sim.currentWorldTime,
  );

  return c.json({ success: true, data: result });
});

// Memory level distribution
router.get('/:id/characters/:characterId/memory-stats', requireUser(), async (c) => {
  const characterId = c.req.param('characterId');
  const dist =
    await memorySummarizerService.getMemoryLevelDistribution(characterId);
  const capacity = await characterMemoryService.getCapacityUsage(characterId);
  return c.json({ success: true, data: { distribution: dist, capacity } });
});

// Import novel
const importNovelSchema = z.object({
  title: z.string().min(1).max(200),
  text: z.string().min(100).max(5_000_000),
  crueltyLevel: z.number().min(1).max(10).optional(),
  fortuneDensity: z.number().min(1).max(10).optional(),
  deathRisk: z.number().min(1).max(10).optional(),
});

router.post('/import-novel', requireUser(), async (c) => {
  const user = c.get('user')!;
  const body = importNovelSchema.parse(await c.req.json());

  const { novelImportService } = await import(
    '@server/lib/services/NovelImportService'
  );

  console.info(`Starting novel import: "${body.title}" (${body.text.length} chars)`);

  const analysis = await novelImportService.analyzeNovel(body.text);
  const template = novelImportService.generateWorldTemplate(analysis, body.title);

  if (body.crueltyLevel !== undefined) template.crueltyLevel = body.crueltyLevel;
  if (body.fortuneDensity !== undefined) template.fortuneDensity = body.fortuneDensity;
  if (body.deathRisk !== undefined) template.deathRisk = body.deathRisk;

  const sim = await worldSimulationService.createSimulation({
    userId: user.id,
    name: template.name,
    mode: 'novel_import',
    worldTemplate: {
      name: template.name,
      cultivationSystem: template.cultivationSystem,
      initialEra: template.initialEra,
      factions: template.factions,
      mainConflict: template.mainConflict,
      styleGuide: template.styleGuide,
      crueltyLevel: template.crueltyLevel,
      fortuneDensity: template.fortuneDensity,
      deathRisk: template.deathRisk,
      taboos: template.taboos,
    },
  });

  return c.json(
    {
      success: true,
      data: {
        simulation: sim,
        extractedSummary: {
          entityCount: analysis.entities.length,
          characterCount: template.importedCharacters.length,
          factions: template.factions,
          mainConflict: template.mainConflict,
          importedCharacters: template.importedCharacters,
        },
      },
    },
    201,
  );
});

export default router;
