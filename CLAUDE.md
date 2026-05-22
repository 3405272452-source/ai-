# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project

万界道友 (Wanjie Daoyou) — an AIGC-driven xianxia/cultivation text game. Open source (GPL-3.0). The current implementation is a **Hono + React SPA**, not SSR.

## Commands

```bash
bun install                           # Install dependencies
bun run dev                           # Start dev server (Vite + Hono on :5173)
bun run build                         # tsc + vite build (client + server)
bun run start                         # Run built dist/index.js on :3000
bun run preview                       # build + start
bun run lint                          # ESLint
bun run test                          # Vitest (all tests)
bunx vitest run path/to/file.test.ts  # Run a single test file
bun run db:generate                   # Generate Drizzle migration after schema changes
bunx drizzle-kit migrate              # Apply Drizzle business-table migrations
bun run auth:migrate                  # Apply Better Auth schema migrations
bun run auth:generate                 # Regenerate better-auth.schema.sql (only after schema changes)
```

- Dev server → `http://localhost:5173` (serves both frontend and API via `@hono/vite-dev-server`)
- Production → `http://localhost:3000` (single Hono process, SPA fallback for non-API GET/HEAD)
- Tests run **without** Bun (uses Vitest with standard Node). In test env, set `x-daoyou-test-user-id` header to bypass auth.
- DB migrations live in `drizzle/` (Drizzle Kit), filtering on `wanjiedaoyou_*` tables.

## Architecture

```
src/
├── index.ts                      # Root Hono app; cron registration; SPA fallback in prod
├── server/
│   ├── app.ts                    # Hono sub-app: /api/* and /internal/*
│   ├── lib/
│   │   ├── auth/                 # Better Auth config + Hono handler
│   │   ├── drizzle/              # DB connection pool, Drizzle client, schema
│   │   ├── hono/                 # Middleware (auth, validation, error), types, response helpers
│   │   ├── http/                 # AsyncLocalStorage for request context
│   │   ├── redis/                # Redis client + helpers (rankings, locks, rate limits)
│   │   ├── repositories/         # Data access (Drizzle queries, one file per domain)
│   │   ├── services/             # Business logic (battle, alchemy, market, auction, fate, etc.)
│   │   ├── jobs/                 # Cron scheduler (Bun built-in cron) + job runners
│   │   ├── prompts/              # LLM prompt registry
│   │   └── ...                   # dungeon, redeem, admin (SMTP), template, lifespan
│   ├── routes/
│   │   ├── api/                  # Public game API routers
│   │   │   └── admin/            # Admin-only routers
│   │   └── internal/             # Cron endpoints (protected by CRON_SECRET)
│   └── utils/
├── react-app/                    # React 19 SPA (React Router 7, Tailwind CSS 4)
│   ├── routes/                   # File-based page routes (login, signup, game/*, admin/*)
│   ├── components/
│   │   ├── ui/                   # "Ink" component library (21 shared components, ink-brush style)
│   │   ├── game-shell/           # App shell: top HUD, bottom dock, scene frame, navigation
│   │   ├── layout/               # Shared layout primitives
│   │   └── feature/              # Feature-specific components (battle, map, home, etc.)
│   ├── lib/                      # Hooks, contexts, API client, auth helpers, router guards
│   └── layouts/                  # Layout components
└── shared/                       # Zero-dependency shared code (imported by both server & client)
    ├── engine/
    │   ├── battle-v5/            # Turn-based timeline battle engine (ECS-like: Units, Abilities, Buffs, Effects)
    │   ├── creation-v2/          # Item/pill creation engine (affixes, budgets, recipes, composing)
    │   ├── cultivator/           # Character generation engine
    │   ├── cultivation/          # Cultivation/realm system
    │   ├── market/               # Market pricing & appraisal
    │   ├── material/             # Material generation
    │   └── resource/             # Resource yield engine
    ├── config/                   # Game configs (alchemy, market, consumables, redeem presets)
    ├── contracts/                # Shared API types (ApiResult<T>, Player, WorldChat, Feedback)
    ├── data/                     # Static game data
    ├── lib/                      # Constants, battle lib, dungeon lib, game lib, utils
    └── types/                    # Shared TypeScript types
```

### Path Aliases (defined in vite.config.ts)

| Alias | Path |
|-------|------|
| `@app` | `src/react-app` |
| `@server` | `src/server` |
| `@shared` | `src/shared` |

### Key Architectural Patterns

**Engine layer** (`src/shared/engine/`) is framework-independent — no React, no Hono, no DB. Engines are pure TypeScript and can be tested in isolation. The **battle-v5** engine uses an event-driven ECS-like architecture (Unit → AbilityContainer/BuffContainer/AttributeSet, EventBus, CombatStateMachine). The **creation-v2** engine uses affix/budget/composer patterns for procedural item generation.

**API layer** follows Hono middleware chains: `requireUser()` or `requireActiveCultivator()` → `validateJson(schema)` / `validateQuery(schema)` → route handler. Authenticated user and active cultivator are stored on `c.var` (`AppEnv` type). All API responses use the `ApiResult<T>` contract: `{ success: true, data }` or `{ success: false, error }`.

**Repository pattern**: Data access lives in `src/server/lib/repositories/`. Services consume repositories and contain business logic. Routes are thin — they call services and return JSON.

**Request context**: `src/server/lib/http/context.ts` wraps Hono context in `AsyncLocalStorage` so it can be accessed anywhere during a request without threading through parameters.

**Auth**: Better Auth with email OTP + email/password + optional GitHub OAuth. Auth-protected routes use `requireUser()` middleware. Turnstile is required for sign-in/sign-up/reset endpoints.

**Cron**: Three scheduled jobs — auction-expire (every 2 min), bet-battle-expire (every 2 min), rank-rewards (daily at midnight Beijing time). In production, Bun's built-in cron runs them in-process. They also have HTTP endpoints at `/internal/cron/*` protected by `CRON_SECRET` Bearer token. Jobs use Redis distributed locks for idempotency.

**Ink UI components**: The design system (`src/react-app/components/ui/`) provides 21 components with an ink-brush/watercolor aesthetic. All use Tailwind CSS 4. Components follow CVA (class-variance-authority) patterns for variants.

### Frontend Routing

React Router 7 with lazy routes. Main game flow under `/game/*` uses `GameViewportLayout` shell (top HUD + bottom dock navigation + scrollable scene body). The shell has three conceptual layers: **identity** (scene name in HUD), **task** (scene body content), **navigation** (bottom dock). See `.agents/skills/daoyou-game-ui/SKILL.md` for the full UI design spec — it governs how new scene pages should structure these layers.

### AI Integration

Uses Vercel AI SDK with pluggable providers. Provider selection via `PROVIDER_CHOOSE` env var (`deepseek`, `ark`, `kimi`, `alibaba`, `openrouter`, or OpenAI-compatible). Each provider has its own `*_API_KEY`, `*_BASE_URL`, `*_MODEL_USE`, `*_MODEL_FAST_USE` env vars. Prompts are registered in `src/server/lib/prompts/registry.ts`.

### Environment Variables

Critical: `DATABASE_URL`, `BETTER_AUTH_SECRET`, `BETTER_AUTH_URL`. Production cron: `CRON_SECRET`. Optional: `REDIS_URL`, `ADMIN_EMAILS`, SMTP config, Turnstile keys, AI provider keys. See `.env.example` and README.md for the full list.

## Code Style Notes

- Prettier: single quotes, semicolons, trailing commas, 80 char width
- Tailwind classes sorted via `prettier-plugin-tailwindcss`
- Imports organized via `prettier-plugin-organize-imports`
- ESLint with typescript-eslint recommended + react-hooks + react-refresh
- Test files: `@typescript-eslint/no-explicit-any` and `no-unused-vars` are relaxed
- All new DB tables use the `wanjiedaoyou_` prefix (enforced by Drizzle tablesFilter)

## Development Workflows

### Adding a new API route

1. Create `src/server/routes/api/<name>.router.ts` — a `new Hono<AppEnv>()` router
2. Export it, import and mount it in `src/server/routes/api/index.ts`:
   ```
   apiRouter.route('/<prefix>', <name>Router);
   ```
3. Use the middleware chain: `requireUser()` or `requireActiveCultivator()` → `validateJson(schema)` / `validateQuery(schema)` → handler
4. Validated JSON/query is accessible via `getValidatedJson<T>(c)` / `getValidatedQuery<T>(c)` from `@server/lib/hono/middleware`
5. All responses must use the `ApiResult<T>` contract from `@shared/contracts/http`: `{ success: true, data }` or `{ success: false, error }`

### Adding a new DB table

1. Define the table in `src/server/lib/drizzle/schema.ts` using `pgTable('wanjiedaoyou_<name>', {...})`
2. Run `bun run db:generate` to create a Drizzle migration SQL file in `drizzle/`
3. Run `bunx drizzle-kit migrate` to apply the migration
4. Create a repository in `src/server/lib/repositories/<name>Repository.ts` — use `DbExecutor` from `@server/lib/drizzle/db` (preferred) or direct Drizzle `db` for simple queries
5. Create a service in `src/server/lib/services/<Name>Service.ts` that consumes repositories

### Test conventions

- Tests are co-located with the module they test (e.g., `src/server/routes/api/alchemy-formulas.router.test.ts` next to `alchemy-formulas.router.ts`)
- Test framework: Vitest with `globals: true` — `describe`, `it`, `expect` are available without imports
- Test environment: `node` (not Bun), configured in `vitest.config.ts`
- Auth bypass: set `NODE_ENV=test` and include `x-daoyou-test-user-id` header to skip Better Auth
- Run a single test: `bunx vitest run path/to/file.test.ts`

### Frontend route conventions

- React Router 7 with file-based routing under `src/react-app/routes/`
- Game pages live under `src/react-app/routes/game/<scene>/` and use `GameViewportLayout` shell (applied in `src/react-app/routes/game/layout.tsx`)
- Non-game pages (login, signup, etc.) are at top-level `src/react-app/routes/<name>/`
- Each route folder typically contains `route.tsx` (page component) and optionally `components/` for sub-components
- React Router lazy-loads routes: no dynamic `import()` wrappers needed, the router handles splitting

### Ink UI component patterns

- 21 components in `src/react-app/components/ui/` using CVA (class-variance-authority) for variant management
- Default ink-brush/watercolor aesthetic via Tailwind CSS 4
- Import via `@app/components/ui/<name>`; component classes merged with `clsx` + `tailwind-merge`
- When adding a shared UI component: put it in `src/react-app/components/ui/`, export from the component file, do NOT add index-barrel re-exports unless one already exists for that pattern

## Key Design Documents

- `docs/condition-pill-alchemy-redesign.md` — design rationale for the condition-based pill alchemy system
- `docs/game-layout-ownership.md` — component ownership and responsibility in `GameViewportLayout`
- `docs/天道模拟改造计划.md` — Tiandao (Heavenly Dao) world simulation overhaul plan
- `.agents/skills/daoyou-game-ui/SKILL.md` — UI design spec for main game flow pages; governs identity/task/navigation layer separation, typography, ornament semantics

## Recently Added

- **Tiandao engine** (`src/shared/engine/tiandao/`): World simulation engine with `WorldClock`, `EventQueue`, `ProbabilityEngine` — drives world events, character simulation, and heavenly dao mechanics. Accessed via `HeavenlyDaoService` and `WorldSimulationService` on the server side.
- **Character memory & cognition** (`CharacterMemoryService`, `CharacterCognitionService`, `MemorySummarizerService`): AI-powered memory system for cultivators, backed by vector embeddings (`EmbeddingService`) and PostgreSQL pgvector.
