# CLAUDE.md

For side-specific conventions, see:
- `@apps/app/CLAUDE.md` — frontend (Next.js 16 + tRPC client + DSFR)
- `@apps/backend/CLAUDE.md` — backend (NestJS 11 + tRPC + Drizzle)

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
- Add a test only if you can name the regression it would catch that would go unnoticed today. Low-value tests slow the CI and make refactors harder, and a code change does not always need one.
- Reuse the existing coverage first. Test observable behavior, not implementation details, mocks or the framework itself.
- Skip redundant cases and exhaustive combinations with no business meaning. Pick the cheapest test level that gives enough confidence.
- For a bug fix, check that the test fails without the fix.

## Code comments

- Write as few comments as possible: the code is the source of truth, and a comment drifts out of sync and misleads the next reader.
- A comment only says why (a constraint, a non-obvious choice), never what the code already says.

## Branches, commits and pull requests

- Commit messages follow Conventional Commits (`type(scope): description`). The CI checks them with `.github/scripts/check-commit-messages.sh`, and the release changelog is built from them.
- A branch tied to a Notion ticket starts with the ticket ID, e.g. `TET-8416/cot-premiere-etoile`. Notion then links the PR to the ticket by itself, so don't add the link by hand.
- When given a Notion ticket link, read the ticket and find the cause in the code, then summarize the diagnosis to the user before changing anything.
- One PR, one topic. An off-topic change found on the way goes to its own branch and PR, so each PR stays reviewable on its own.
- Rebase on the PR's target branch before pushing: `main` by default, the parent branch for a stacked PR. Resolve conflicts, then rerun the affected tests.
- Squash to the fewest commits before pushing: one when the change is a whole, one per topic otherwise. In a stacked PR, squash only the PR's own commits, never the parent branch's.
- After a squash or a rebase, push with `git push --force-with-lease --force-if-includes`. If the push is refused, the remote branch has commits you don't have locally: integrate them before rewriting, so a teammate's work is never overwritten.

## Once a pull request is open

Opening the PR stays the user's call. Once a PR is open and ready for review (not a draft), watch it until the CI passes and the CodeRabbit feedback is handled, so nobody has to ask for it each time.

- CI failure: read the job logs, fix the cause, push. If the failure doesn't come from the PR (flaky test, infra outage), say so instead of fixing it.
- CodeRabbit comment: check it against the current code and fix it if it holds. Reply on the thread in one or two sentences (fixed, or why not), then resolve the thread.
- Human reviewer comment: propose the fix and the reply to the user, and leave the thread for them to resolve.

## Paid external AI calls — humans only (strict)

**Never trigger, as an agent, an AI feature that calls an external paid API** (Gemini / Vertex AI through `LlmService`: the AI plan import, the collectivité analysis, or anything built on them). Each run can cost a lot, and that spending must stay controlled and started by hand.

- Don't enqueue jobs, don't call the endpoints (`POST …/plans/import-ia`, analysis mutations…), don't run a script or a spec that reaches the real model, not even "to validate" a prompt or a model switch.
- Automated tests must keep a fake LLM (see `ai-plan-import.full-flow.e2e-spec.ts`). Never wire a real provider into a spec.
- When a real run is needed, stop and hand it to the human: give the exact command or UI steps and let them launch it. For the AI import, that command is `make ai-import-eval f=<document>` (see `apps/backend/src/plans/ai-plan-import/eval/README.md`).

## Whole-repo gotchas

- Domain names stay in French in code (`fiche`, `mesure`, `collectivite`, `referentiel`). Don't translate them.
- Files prefixed `[deprecated]` or `DEPRECATED_…` are tech debt — never copy patterns from them.
- Personal Claude overrides go in `./.claude.local.md` (gitignored), not in this file.
