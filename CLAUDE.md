# CLAUDE.md

For side-specific conventions, see:
- `@apps/app/CLAUDE.md` — frontend (Next.js 16 + tRPC client + DSFR)
- `@apps/backend/CLAUDE.md` — backend (NestJS 11 + tRPC + Drizzle)

Team working conventions (code comments, PRs, reviews, Notion tickets), loaded in every session:
@.claude/skills/tet-mode/SKILL.md

## Project Overview

**Territoires en Transitions** — a government digital platform (ADEME / beta.gouv.fr) helping French local governments track ecological transition actions (CAE/ECI/TE referentials). Manages action plans, indicators, audits, and scoring.

## Commands

```bash
# Single backend test file or name pattern
nx test backend 'filename.spec.ts'
nx test backend 'referentiels'

# Database (local stack = docker-compose, driven by the Makefile)
make db-init          # Services + migrations + référentiels + seed data
make db-migrate       # Apply sqitch migrations only
make db-seed          # Load test data if the DB is empty
make db-reset         # ⚠ Destroy local data, then re-init
make db-shell         # psql into the local DB
```

`act` is only for the workflow-level dev jobs (`.github/workflows/dev.yml`, e.g.
`act -j db-restore`). Those run against the Supabase-CLI stack used by the CI
(`supabase_db_tet`), which is separate from the docker-compose stack above.

## Architecture

Nx monorepo with pnpm. Data flow: Frontend (`useQuery`/`useMutation`) → tRPC Router → Application Service → Repository (Drizzle ORM) → PostgreSQL (Supabase).

## Naming & File Conventions (ADR 0003)

- **Files and folders**: `kebab-case`.
- **Language**: business domain names/entities in **French**, all code/technical constructs in **English**. Never anglicise a domain term (`fiche` stays `fiche`, not `record`).
- **File suffix indicates type**: `fiche-action.table.ts`, `fiche-action.dto.ts`, `list-fiches.service.ts`, `list-fiches.router.ts`.
- **Actions start with a verb**: `list-mesures.service.ts` / `class ListMesuresService` / `use-list-mesures.ts`.
- Preferred verbs: `get`, `list`, `upsert`, `create`, `delete`, `add`, `remove`, `send`, `receive`, `validate`, `calculate`, `build`, `toggle`, `is/has/can`.
- `data-test` attributes prefixed with context: `data-test="referentiels.snapshots.figer-referentiel-button"`.

### Domain structure (fixed — don't add new domains without team validation)

`users` / `collectivites` (membres, personnalisations, documents) / `referentiels` (définitions, scores, labellisations) / `indicateurs` (trajectoires) / `plans` (plans, fiches, modeles) / `shared`.

## Testing (cross-cutting)

- Tests are **colocated** with source files.
- DB tests: pgTAP in `data_layer/tests/`.

## Paid external AI calls — humans only (strict)

**Never trigger, as an agent, an AI feature that calls an external paid API** (Gemini / Vertex AI through `LlmService`: the AI plan import, the collectivité analysis, or anything built on them). Each run can cost a lot, and that spending must stay controlled and started by hand.

- Don't enqueue jobs, don't call the endpoints (`POST …/plans/import-ia`, analysis mutations…), don't run a script or a spec that reaches the real model, not even "to validate" a prompt or a model switch.
- Automated tests must keep a fake LLM (see `ai-plan-import.full-flow.e2e-spec.ts`). Never wire a real provider into a spec.
- When a real run is needed, stop and hand it to the human: give the exact command or UI steps and let them launch it. For the AI import, that command is `make ai-import-eval f=<document>` (see `apps/backend/src/plans/ai-plan-import/eval/README.md`).

## Whole-repo gotchas

- Domain names stay in French in code (`fiche`, `mesure`, `collectivite`, `referentiel`). Don't translate them.
- Files prefixed `[deprecated]` or `DEPRECATED_…` are tech debt — never copy patterns from them.
- Personal Claude overrides go in `./.claude.local.md` (gitignored), not in this file.
