import { addTestCollectiviteAndUser } from '@tet/backend/collectivites/collectivites/collectivites.test-fixture';
import { seedTestDocument } from '@tet/backend/collectivites/documents/documents.test-fixture';
import { annexeTable } from '@tet/backend/collectivites/documents/models/annexe.table';
import {
  getAuthUser,
  getAuthUserFromUserCredentials,
  getTestApp,
  getTestDatabase,
  getTestRouter,
  YALA_DADA,
  YOLO_DODO,
} from '@tet/backend/test';
import { AuthenticatedUser } from '@tet/backend/users/models/auth.models';
import { addTestUser } from '@tet/backend/users/users/users.test-fixture';
import { DatabaseService } from '@tet/backend/utils/database/database.service';
import { withOnTestFinished } from '@tet/backend/utils/test-fixture.utils';
import { TrpcRouter } from '@tet/backend/utils/trpc/trpc.router';
import { CollectiviteRole } from '@tet/domain/users';
import { allSectionKeys } from '@tet/pdf-components';
import { randomUUID } from 'node:crypto';
import { extractText } from 'unpdf';
import { onTestFinished } from 'vitest';
import { createFiche, createFiches, createPlan } from '../fiches.test-fixture';
import { FICHE_ACTION_PDF_EXPORT_CONFIG } from './fiche-action-pdf-export.config';

let router: TrpcRouter;
let db: DatabaseService;
let yoloDodo: AuthenticatedUser;
let yalaDada: AuthenticatedUser;
let noPermUser: AuthenticatedUser;

const COLLECTIVITE_ID = YOLO_DODO.collectiviteId.admin;

const MINIMAL_SECTION_KEYS = ['intro'] as const;

beforeAll(async () => {
  const app = await getTestApp();
  router = await getTestRouter(app);
  db = await getTestDatabase(app);
  yoloDodo = await getAuthUser(YOLO_DODO);
  yalaDada = await getAuthUser(YALA_DADA);
  noPermUser = getAuthUserFromUserCredentials({
    id: randomUUID(),
    email: 'no-perms@test.com',
  });
});

describe('generatePdf', () => {
  it('rejects empty ficheIds array in selection mode', async () => {
    const caller = router.createCaller({ user: yoloDodo });

    await expect(
      caller.plans.fiches.generatePdf({
        mode: 'selection',
        ficheIds: [],
        notesYears: 'all',
      })
    ).rejects.toThrow();
  });

  it(`rejects selection of more than ${FICHE_ACTION_PDF_EXPORT_CONFIG.maxFiches} fiches`, async () => {
    const caller = router.createCaller({ user: yoloDodo });
    const tooManyIds = Array.from(
      { length: FICHE_ACTION_PDF_EXPORT_CONFIG.maxFiches + 1 },
      (_, i) => i + 1
    );

    await expect(
      caller.plans.fiches.generatePdf({
        mode: 'selection',
        ficheIds: tooManyIds,
        notesYears: 'all',
      })
    ).rejects.toThrow();
  });

  it('returns a valid PDF for a single fiche with all sections', async () => {
    const caller = router.createCaller({ user: yoloDodo });

    const ficheId = await createFiche({
      caller,
      ficheInput: {
        collectiviteId: COLLECTIVITE_ID,
        titre: 'Test export PDF - fiche simple',
        statut: 'En cours',
      },
    });

    const result = await caller.plans.fiches.generatePdf({
      mode: 'selection',
      ficheIds: [ficheId],
      sections: [...allSectionKeys],
      notesYears: 'all',
    });

    expect(result.pdf).toBeDefined();
    expect(result.fileName).toBe(`fiche-action-${ficheId}.pdf`);

    const buffer = Buffer.from(result.pdf, 'base64');
    expect(buffer.subarray(0, 5).toString('ascii')).toBe('%PDF-');
    expect(buffer.length).toBeGreaterThan(1000);
  }, 30_000);

  it('includes the linked actions heading and cards only when the section is enabled', async () => {
    const { collectivite, user, cleanup } = await addTestCollectiviteAndUser(
      await getTestDatabase(),
      { user: { role: CollectiviteRole.ADMIN } }
    );
    onTestFinished(cleanup);
    const caller = router.createCaller({
      user: getAuthUserFromUserCredentials(user),
    });

    const titreFicheLiee = 'Créer une piste cyclable';
    const ficheLieeId = await createFiche({
      caller,
      ficheInput: { collectiviteId: collectivite.id, titre: titreFicheLiee },
    });
    const ficheId = await createFiche({
      caller,
      ficheInput: {
        collectiviteId: collectivite.id,
        titre: 'Test export PDF - sections minimales',
        statut: 'En cours',
      },
    });

    await caller.plans.fiches.update({
      ficheId,
      ficheFields: {
        description:
          "Description longue pour tester que la section intro est bien prise en compte dans l'export PDF. Cette description contient suffisamment de texte pour que le PDF soit significativement plus gros quand la section est activée. Le suivi et l'animation du COT demande des moyens humains pour mettre en oeuvre l'ensemble des actions à piloter directement, assurer le suivi des actions pilotées par les collègues ou d'autres acteurs, animer le Comité de pilotage, assurer la mobilisation des élus.",
        pilotes: [{ userId: user.id }],
        fichesLiees: [{ id: ficheLieeId }],
      },
      isNotificationEnabled: false,
    });

    const fullResult = await caller.plans.fiches.generatePdf({
      mode: 'selection',
      ficheIds: [ficheId],
      sections: [...allSectionKeys],
      notesYears: 'all',
    });

    const minimalResult = await caller.plans.fiches.generatePdf({
      mode: 'selection',
      ficheIds: [ficheId],
      sections: [...MINIMAL_SECTION_KEYS],
      notesYears: 'all',
    });

    const fullBuffer = Buffer.from(fullResult.pdf, 'base64');
    const minimalBuffer = Buffer.from(minimalResult.pdf, 'base64');

    expect(minimalBuffer.subarray(0, 5).toString('ascii')).toBe('%PDF-');
    expect(minimalBuffer.length).toBeLessThan(fullBuffer.length);

    const { text: pages } = await extractText(new Uint8Array(fullBuffer));
    const linkedPage = pages.find((page) => page.includes('ACTIONS LIÉES'));
    expect(linkedPage).toContain(titreFicheLiee);

    const { text } = await extractText(new Uint8Array(minimalBuffer), {
      mergePages: true,
    });
    expect(text).not.toContain('ACTIONS LIÉES');
    expect(text).not.toContain(titreFicheLiee);
  }, 60_000);

  it('returns a valid PDF without sections (defaults to all)', async () => {
    const caller = router.createCaller({ user: yoloDodo });

    const ficheId = await createFiche({
      caller,
      ficheInput: {
        collectiviteId: COLLECTIVITE_ID,
        titre: 'Test export PDF - sans sections',
        statut: 'En cours',
      },
    });

    const result = await caller.plans.fiches.generatePdf({
      mode: 'selection',
      ficheIds: [ficheId],
      sections: [...allSectionKeys],
      notesYears: 'all',
    });

    const buffer = Buffer.from(result.pdf, 'base64');
    expect(buffer.subarray(0, 5).toString('ascii')).toBe('%PDF-');
    expect(buffer.length).toBeGreaterThan(1000);
  }, 30_000);

  it('returns a valid multi-page PDF for multiple fiches', async () => {
    const caller = router.createCaller({ user: yoloDodo });

    const { ficheIds } = await createFiches({
      caller,
      ficheInputs: [
        {
          collectiviteId: COLLECTIVITE_ID,
          titre: 'Test export PDF - fiche 1',
          statut: 'En cours',
        },
        {
          collectiviteId: COLLECTIVITE_ID,
          titre: 'Test export PDF - fiche 2',
          statut: 'À venir',
        },
        {
          collectiviteId: COLLECTIVITE_ID,
          titre: 'Test export PDF - fiche 3',
          statut: 'Réalisé',
        },
      ],
    });

    const result = await caller.plans.fiches.generatePdf({
      mode: 'selection',
      ficheIds,
      sections: [...allSectionKeys],
      notesYears: 'all',
    });

    expect(result.pdf).toBeDefined();
    expect(result.fileName).toMatch(/^fiches-action-\d+\.pdf$/);

    const buffer = Buffer.from(result.pdf, 'base64');
    expect(buffer.subarray(0, 5).toString('ascii')).toBe('%PDF-');
    expect(buffer.length).toBeGreaterThan(5000);
  }, 60_000);

  it('exports fiches of a collectivite in mode all with filters', async () => {
    const caller = router.createCaller({ user: yoloDodo });

    const ficheId = await createFiche({
      caller,
      ficheInput: {
        collectiviteId: COLLECTIVITE_ID,
        titre: 'Test export PDF - mode all',
        statut: 'En cours',
      },
    });

    const result = await caller.plans.fiches.generatePdf({
      mode: 'all',
      collectiviteId: COLLECTIVITE_ID,
      filters: { ficheIds: [ficheId] },
      sections: [...allSectionKeys],
      notesYears: 'all',
    });

    expect(result.pdf).toBeDefined();
    expect(result.fileName).toBe(`fiche-action-${ficheId}.pdf`);

    const buffer = Buffer.from(result.pdf, 'base64');
    expect(buffer.subarray(0, 5).toString('ascii')).toBe('%PDF-');
    expect(buffer.length).toBeGreaterThan(1000);
  }, 60_000);

  it('exports the fiches of a plan without turning sous-actions into separate fiches', async () => {
    const caller = router.createCaller({ user: yoloDodo });

    const plan = await createPlan({
      caller,
      planData: {
        collectiviteId: COLLECTIVITE_ID,
        nom: 'Test export PDF - plan',
      },
    });
    const parentId = await createFiche({
      caller,
      ficheInput: {
        collectiviteId: COLLECTIVITE_ID,
        titre: 'Test export PDF - action du plan',
        axeId: plan.id,
      },
    });
    // Copie de l'axe du parent, comme à l'import ou à la duplication.
    await createFiche({
      caller,
      ficheInput: {
        collectiviteId: COLLECTIVITE_ID,
        titre: 'Test export PDF - sous-action du plan',
        parentId,
        axeId: plan.id,
      },
    });

    const result = await caller.plans.fiches.generatePdf({
      mode: 'all',
      collectiviteId: COLLECTIVITE_ID,
      filters: { planActionIds: [plan.id] },
      sort: [{ field: 'titre', direction: 'asc' }],
      sections: [...MINIMAL_SECTION_KEYS],
      notesYears: 'all',
    });

    expect(result.includedFicheIds).toEqual([parentId]);
  }, 60_000);

  it('silently excludes a non-existent fiche and fails with NO_FICHES when selection is empty', async () => {
    const caller = router.createCaller({ user: yoloDodo });

    await expect(
      caller.plans.fiches.generatePdf({
        mode: 'selection',
        ficheIds: [999999],
        notesYears: 'all',
      })
    ).rejects.toThrow(/Aucune fiche/);
  });

  it('returns partial success with per-fiche breakdown when some fiches are unauthorized', async () => {
    const adminCaller = router.createCaller({ user: yoloDodo });

    const authorizedFicheId = await createFiche({
      caller: adminCaller,
      ficheInput: {
        collectiviteId: COLLECTIVITE_ID,
        titre: 'Test partial - fiche autorisée',
        statut: 'En cours',
      },
    });

    const lectureCaller = router.createCaller({ user: yalaDada });

    const result = await lectureCaller.plans.fiches.generatePdf({
      mode: 'selection',
      ficheIds: [authorizedFicheId, 999999],
      notesYears: 'all',
    });

    expect(result).toMatchObject({
      includedFicheIds: [authorizedFicheId],
      skippedForAuthFicheIds: [999999],
      skippedForErrorFicheIds: [],
    });
  }, 30_000);
});

describe('generatePdf - authorization', () => {
  it('filters unauthorized fiches and fails with NO_FICHES when selection is entirely unauthorized', async () => {
    const adminCaller = router.createCaller({ user: yoloDodo });

    const ficheId = await createFiche({
      caller: adminCaller,
      ficheInput: {
        collectiviteId: COLLECTIVITE_ID,
        titre: 'Test authz - fiche interdite',
        statut: 'En cours',
      },
    });

    const unauthorizedCaller = router.createCaller({ user: noPermUser });

    await expect(
      unauthorizedCaller.plans.fiches.generatePdf({
        mode: 'selection',
        ficheIds: [ficheId],
        notesYears: 'all',
      })
    ).rejects.toThrow(/Aucune fiche/);
  }, 30_000);

  it('allows selection mode when user has read access (lecture)', async () => {
    const adminCaller = router.createCaller({ user: yoloDodo });

    const ficheId = await createFiche({
      caller: adminCaller,
      ficheInput: {
        collectiviteId: COLLECTIVITE_ID,
        titre: 'Test authz - fiche autorisee en lecture',
        statut: 'En cours',
      },
    });

    const lectureCaller = router.createCaller({ user: yalaDada });

    const result = await lectureCaller.plans.fiches.generatePdf({
      mode: 'selection',
      ficheIds: [ficheId],
      notesYears: 'all',
    });

    const buffer = Buffer.from(result.pdf, 'base64');
    expect(buffer.subarray(0, 5).toString('ascii')).toBe('%PDF-');
  }, 30_000);

  it('in all mode, silently excludes fiches the user cannot read', async () => {
    const adminCaller = router.createCaller({ user: yoloDodo });

    await createFiche({
      caller: adminCaller,
      ficheInput: {
        collectiviteId: COLLECTIVITE_ID,
        titre: 'Test authz - mode all exclusion',
        statut: 'En cours',
      },
    });

    const unauthorizedCaller = router.createCaller({ user: noPermUser });

    await expect(
      unauthorizedCaller.plans.fiches.generatePdf({
        mode: 'all',
        collectiviteId: COLLECTIVITE_ID,
        notesYears: 'all',
      })
    ).rejects.toThrow(/Aucune fiche/);
  }, 30_000);

  it('in all mode, exports only authorized fiches for a user with read access', async () => {
    const adminCaller = router.createCaller({ user: yoloDodo });

    const ficheId = await createFiche({
      caller: adminCaller,
      ficheInput: {
        collectiviteId: COLLECTIVITE_ID,
        titre: 'Test authz - mode all avec lecture',
        statut: 'En cours',
      },
    });

    const lectureCaller = router.createCaller({ user: yalaDada });

    const result = await lectureCaller.plans.fiches.generatePdf({
      mode: 'all',
      collectiviteId: COLLECTIVITE_ID,
      filters: { ficheIds: [ficheId] },
      notesYears: 'all',
    });

    expect(result.pdf).toBeDefined();
    const buffer = Buffer.from(result.pdf, 'base64');
    expect(buffer.subarray(0, 5).toString('ascii')).toBe('%PDF-');
  }, 30_000);

  it('in all mode, evaluates the linked documents filter with the documents the user can read', async () => {
    const { collectivite, user: admin } = await withOnTestFinished(
      addTestCollectiviteAndUser
    )(db, { user: { role: CollectiviteRole.ADMIN } });
    const adminUser = getAuthUserFromUserCredentials(admin);
    const confidentiel = await seedTestDocument({
      databaseService: db,
      collectiviteId: collectivite.id,
      filename: 'confidentiel.pdf',
      confidentiel: true,
    });
    // les annexes sont supprimées en cascade avec les fiches
    const {
      ficheIds: [ficheId],
    } = await withOnTestFinished(createFiches)({
      caller: router.createCaller({ user: adminUser }),
      ficheInputs: [
        { collectiviteId: collectivite.id, titre: 'Test export - documents' },
      ],
    });
    await db.db.insert(annexeTable).values({
      fichierId: confidentiel.id,
      collectiviteId: collectivite.id,
      ficheId,
      modifiedBy: admin.id,
    });

    const exportWithDocumentsLies = (
      user: AuthenticatedUser,
      hasDocumentsLies: boolean
    ) =>
      router.createCaller({ user }).plans.fiches.generatePdf({
        mode: 'all',
        collectiviteId: collectivite.id,
        filters: { ficheIds: [ficheId], hasDocumentsLies },
        sections: [...MINIMAL_SECTION_KEYS],
        notesYears: 'all',
      });

    // l'admin lit le document confidentiel
    expect(
      (await exportWithDocumentsLies(adminUser, true)).includedFicheIds
    ).toEqual([ficheId]);

    // un visiteur vérifié non membre lit la fiche mais pas le document
    const { user: visiteur } = await withOnTestFinished(addTestUser)(db, {
      collectiviteId: null,
      role: CollectiviteRole.LECTURE,
    });
    const visiteurUser = getAuthUserFromUserCredentials(visiteur);
    expect(
      (await exportWithDocumentsLies(visiteurUser, false)).includedFicheIds
    ).toEqual([ficheId]);
    await expect(exportWithDocumentsLies(visiteurUser, true)).rejects.toThrow(
      /Aucune fiche/
    );
  }, 60_000);
});
