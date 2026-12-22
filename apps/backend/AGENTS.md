# apps/backend — Backend conventions

NestJS 11 + tRPC + Drizzle + BullMQ.

## DDD layout (ADR 0011)

Organise as `domain/subdomain/feature/` with responsibility-specific file suffixes:

```
plans/fiches/mutate-fiche/
  mutate-fiche.input.ts            # Zod input schema
  mutate-fiche.output.ts           # Zod output schema
  mutate-fiche.service.ts          # Application service (orchestration)
  mutate-fiche.router.ts           # tRPC router
  mutate-fiche.router.e2e-spec.ts  # E2E tests (preferred test approach)
  mutate-fiche.repository.ts       # DB access via Drizzle ORM
  mutate-fiche.adapter.ts          # DB ↔ domain transformation
  mutate-fiche.rules.ts            # Pure business logic (no external deps)
  mutate-fiche.errors.ts           # Typed domain errors (PLURAL — de-facto convention)
  mutate-fiche.worker.ts           # Queue worker (BullMQ)
```

- Keep services under ~300 lines. For complex workflows, split into Application Service (authorization + coordination + side effects) and Domain Service(s) (business rules + persistence).

## Domain boundaries (linted)

A domain imports from its own layer and the ones below, never above:

`utils`, `users`, `shared` < `collectivites` < `indicateurs` < `referentiels`, `plans` < `demarches` < `metrics`

- `no-restricted-imports` enforces it (`layers` in `eslint.config.mjs`), except in tests, fixtures and the composition roots (`utils/trpc/trpc.router.ts`, `utils/mcp/`).
- `eslint-suppressions.json` freezes the violations that predate the rule. It only shrinks: never add to it to get a new import through. Move the code to the higher domain, or have the higher domain call the lower one.
- After removing a violation, run `pnpm exec eslint . --prune-suppressions` from `apps/backend`: ESLint fails on stale suppressions.

## Result pattern (ADR 0012)

Public service methods return `Result<Data, E>` instead of throwing (see `apps/backend/src/utils/result.type.ts` for the type).

- Helpers: `success(data)`, `failure(error, cause?)`, `isSuccess`, `isFailure`, `combineResults` — from `apps/backend/src/utils/result.type.ts`.
- Routers convert Result → TRPCError with `private readonly getResultDataOrThrowError = createTrpcErrorHandler(<feature>ErrorConfig)` (stored on the class, not invoked inline).
- REST `@Controller` classes use `createControllerErrorHandler` instead (maps TRPC codes to `HttpException`s) — `apps/backend/src/utils/nest/controller-error-handler.ts`.

## tRPC routers as NestJS providers

- Every router is an `@Injectable()` class that holds a `router` property built with `this.trpc.router({...})`.
- Domain routers inject and compose sub-routers (`PlanMainRouter` → `UpsertPlanRouter`, `FicheActionBudgetRouter`, …).
- Root composition: `apps/backend/src/utils/trpc/trpc.router.ts` — `AppRouter` is exported as `TrpcRouter['appRouter']`.
- To add a feature router: create the `@Injectable()` class, expose `router`, then wire it into the parent domain router (NOT directly into the root).

## Auth = procedure choice

Pick the procedure factory from `TrpcService` and you're done — **there is no `@UseGuards` and no per-route auth middleware**:

- `publicProcedure` — anyone.
- `anonProcedure` — explicit anonymous.
- `authedProcedure` — requires `AuthenticatedUser`.
- `authedOrServiceRoleProcedure` — user OR service role JWT.
- `serviceRoleProcedure` — service role only (internal endpoints called by external schedulers, should be avoided if possible).

Auth context (`TrpcService.createContext`) prefers the Supabase cookie (`extractAccessTokenFromSupabaseCookie`), with `Authorization: Bearer …` as fallback.

## Services & authorization

- **Services always take context `{ user: AuthenticatedUser, isUserTrusted?: boolean, tx?: Transaction }` as last parameter.** – `apps/backend/src/utils/nest/service-second-arg.utils.ts`. Never read `ctx` inside a service.
- Services always return `Result<T,E>` (see `apps/backend/src/utils/result.type.ts`).
- Generic permission check: `permissionService.isAllowed(user, op, ResourceType, resourceId, tx?)` returns `Result<void, PermissionDenial>` — `apps/backend/src/users/authorizations/permission.service.ts`. Operations are typed strings from `@tet/domain/users` (`PLANS.FICHES.CREATE`, `PLANS.MUTATE`, …).
- Services that return `Result<T,E>` check `permissionResult.success` and convert to `failure('UNAUTHORIZED')` (or map `REFERENTIEL_NOT_WRITABLE` when relevant).
- Fiche-scoped reads/writes: prefer `FicheActionPermissionsService.canReadFiche` / `canWriteFiche` / `canDeleteFiche` — handles fiche sharing, parent-pilote inheritance, and read-restreint logic.
- Multi-step orchestrations: thread an authorization-token object (e.g. `FicheCreateAuthorization.forCollectivite(...)`) rather than re-checking at every layer.

## IDOR rule (recurring — commit `04201725c`)

For any UPDATE/DELETE whose payload carries both an `id` and a parent ID (`collectiviteId`, `ficheId`, …):

1. **WHERE must include the parent ID** alongside `id`: `WHERE id = ? AND collectiviteId = ?`.
2. **SET must NOT include the parent ID** — strip it from the payload before update.
3. **Authorize against the resource's stored parent ID**, not the one in the input.

Reference: `apps/backend/src/plans/axes/upsert-axe/upsert-axe-base.repository.ts:84-103` ("on n'accepte pas le `collectiviteId` du payload comme cible de l'update").

## Transactions

- `TransactionManager` at `apps/backend/src/utils/transaction/transaction-manager.service.ts`. Use `transactionManager.executeSingle(async (tx) => { ... })` for a fresh transaction.
- **Every repository write accepts an optional `tx?: Transaction` as the LAST parameter** and uses `(tx ?? this.databaseService.db)`.
- Thread the same `tx` across services for atomic multi-step writes. Exemplar: `apps/backend/src/demarches/pcaet/create-and-link-plan/create-and-link-plan.service.ts:67-201`.
- `Transaction` type is derived from `DatabaseService['transaction']` (see `apps/backend/src/utils/database/transaction.utils.ts`), not `PgTransaction` directly.

## Drizzle / DB boundary

- Use `*.column.ts` for reusable Drizzle column definitions/types, SQL column expressions and selection objects (for example, `collectivite-id.column.ts`, `collectivite-role.column.ts`, `indicateur-periodicite.column.ts`). Do not use `*.sql.ts` for these modules. Complete table definitions use `*.table.ts`; SQL migrations keep their `.sql` extension. See [ADR 0003](../../doc/adr/0003-conventions-de-code.md#suffix-des-fichiers-avec-son-type).
- Services may call `databaseService.db` directly for simple one-shot queries. The repository pattern is reserved for shared base classes (`UpsertAxeBaseRepository`), `tx`-aware writes, or larger query surfaces.
- Raw `sql\`\`` is allowed. Use `sql.identifier()` for table/column names. Use `sql.raw()` ONLY for already-validated trusted values.
- `buildConflictUpdateColumns(table, columns)` from `apps/backend/src/utils/database/conflict.utils.ts` for `.onConflictDoUpdate({...})`.

## Errors

String-enum + config-map pattern (no class hierarchy):

```ts
const specificErrors = ['UPSERT_X_ERROR', 'NOT_FOUND_X'] as const;
type XSpecificError = (typeof specificErrors)[number];

export const xErrorConfig: TrpcErrorHandlerConfig<XSpecificError> = {
  specificErrors: { UPSERT_X_ERROR: { code: 'INTERNAL_SERVER_ERROR', message: '…' }, ... },
};
export const XErrorEnum = createErrorsEnum(specificErrors); // merges COMMON errors
export type XError = keyof typeof XErrorEnum;
```

Common errors (`SERVER_ERROR`, `UNAUTHORIZED → FORBIDDEN`, `DATABASE_ERROR`, `NOT_FOUND`) come from `apps/backend/src/utils/trpc/common-errors.ts` — already mixed in by `createErrorsEnum`.

## Logging & context

- `private readonly logger = new Logger(<ClassName>.name)` — **never `console.log`**.
- Every log line auto-attaches `correlationId`, `userId`, `authRole`, `collectiviteId`, `referentielId`, `requestPath` via AsyncLocalStorage (plus `posthogDistinctId` = `userId`, and `trace_id`/`span_id` from the OpenTelemetry pino instrumentation) — you don't pass them manually. Logs and traces go to PostHog over OTLP, cf. `utils/telemetry-init.ts`.
- **Key naming matters for log enrichment:** for `collectiviteId` / `referentielId` to surface in logs, the Zod input field must be named exactly that (constants in `collectivites/collectivite-api.constants.ts` and `referentiels/models/referentiel-api.constants.ts`).
- Errors auto-forward to PostHog error tracking via `AllExceptionsFilter` and the tRPC `onError` hook (client-fault codes — UNAUTHORIZED, TOO_MANY_REQUESTS — are logged at `warn` and filtered out). Uncaught exceptions and unhandled rejections (including a failed bootstrap) are autocaptured, then the process exits — cf. `utils/error-tracking/error-tracking.client.ts`.

## Side effects

- **Emails:** `EmailService.sendEmail(...)` at `apps/backend/src/utils/email/email.service.ts`. Returns a custom Result with `{ messageId, status: 'pending'|'rejected'|'unknown'|'not-whitelisted', errorMessage }`. React Email templates colocated as `*.email.tsx`. Whitelist enforced via `SMTP_TO_EMAIL_WHITELIST` env var.
- **Notifications:** `NotificationsService.createPendingNotification(...)`. Content generators register at construction time via `notificationsService.registerContentGenerator(NotifiedOnEnum.X, ...)`. **No Nest event bus.**
- **Storage:** `SupabaseService.saveInStorage({ bucket, path, file, mimeType })` at `apps/backend/src/utils/database/supabase.service.ts` (not `utils/supabase/`).
- **Analytics (PostHog):** `TrackingService.capture({ distinctId, event, properties, groups })`. Always pass `groups: { collectivite: String(collectiviteId) }`, otherwise the event can't be crossed with the collectivité's type, region or population. Event names are constants per domain (`domaine:sous-domaine:action`); capture after the `Result` succeeds, never inside the transaction. Démarches PCAET go through `DemarchePcaetTrackingService` (`demarches/pcaet/shared/tracking/`), which adds the common properties in snake_case.
- **Queues:** BullMQ via `@nestjs/bullmq`. `*.queue.ts` declares the queue + options; `*.worker.ts` extends `WorkerHost` with `@Processor(QUEUE_NAME, { lockDuration, concurrency, maxStalledCount })`. Vitest uses a per-process prefix to isolate parallel runs.
- **CRON: there is no `@nestjs/schedule`.** Recurring tasks are `serviceRoleProcedure` mutations called by an external scheduler. Choose: external schedule → `serviceRoleProcedure` mutation; in-process async → BullMQ.

## Configuration

- `ConfigurationService.get('VAR_NAME')` only — **never `process.env.X`**.
- Single Zod schema at `apps/backend/src/utils/config/configuration.model.ts`. Required boot vars: `z.string().min(1)`. Optional/feature-flag-y: `z.string().optional()` with a comment explaining why (mirror the `GOOGLE_API_KEY` / `GEMINI_MODEL` style).
- Numeric vars: `z.coerce.number().int().positive().prefault(default)`.
- Production sets `ignoreEnvFile: true` — env comes from the deployment platform.

## Testing

- Prefer `*.router.e2e-spec.ts` (full NestJS app + real DB) over unit tests with mocks.
- Setup pattern:

  ```ts
  beforeAll(async () => {
    app = await getTestApp();
    router = await getTestRouter(app);
    databaseService = await getTestDatabase(app);
    const { collectivite, user } = await addTestCollectiviteAndUser(databaseService, { user: { role: CollectiviteRole.ADMIN } });
    authenticatedUser = getAuthUserFromUserCredentials(user);

    return async () => {
      await app.close();
    };
  });
  ```

- Build callers with `router.createCaller({ user: authenticatedUser })`.
- **Use `getAuthUserFromUserCredentials(user)` (fast, synchronous).** `getAuthUser()` round-trips Supabase signInWithPassword — slow; avoid unless you genuinely need a real session.
- Always use fresh collectivité and user fixtures (do not use seeded `collectiviteId: 1`): `addTestCollectiviteAndUser(db, ...)` from `collectivites/collectivites/collectivites.test-fixture.ts`. Search `*.test-fixture.ts` for per-domain fixtures.
- With fresh fixtures, no need to cleanup. If you need to cleanup, use Vitest's `onTestFinished(async () => { ... })` rather than `afterEach`.

## Things that bite newcomers

- `Result.data` (not `Result.value`).
- File suffix is `.errors.ts` (plural).
- `.effect.ts` does not exist — put side effects in `.service.ts` / `.email.tsx` / `.worker.ts`.
- `authedProcedure` IS the auth check — there is no separate guard.
- Services receive `user` as a parameter; don't read `ctx` inside services.
- Drop the parent ID (`collectiviteId`, `ficheId`, …) from any SET clause; include it in WHERE.
- `permissionService.isAllowed(...)` → `Result`; check `.success` in Result-returning services. Use `assertAllowed` only when throwing is intended.
- No `@nestjs/schedule` — use `serviceRoleProcedure` for cron, BullMQ for in-process queues.
- `getAuthUserFromUserCredentials` is fast; `getAuthUser` is slow.
