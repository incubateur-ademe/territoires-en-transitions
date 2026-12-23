import { INestApplication } from '@nestjs/common';
import { addTestCollectiviteAndUser } from '@tet/backend/collectivites/collectivites/collectivites.test-fixture';
import { buildRandomDocumentHash } from '@tet/backend/collectivites/documents/documents.test-fixture';
import { demarcheTable } from '@tet/backend/demarches/shared/models/demarche.table';
import {
  getAuthUserFromUserCredentials,
  getTestApp,
  getTestDatabase,
  getTestRouter,
} from '@tet/backend/test';
import { AuthenticatedUser } from '@tet/backend/users/models/auth.models';
import { DatabaseService } from '@tet/backend/utils/database/database.service';
import { PcaetDemandeAvisEtatEnum } from '@tet/domain/demarches';
import { CollectiviteRole } from '@tet/domain/users';
import { eq, inArray } from 'drizzle-orm';
import { demarchePlanActionTable } from '@tet/backend/demarches/shared/models/demarche-plan-action.table';
import { createFicheAndCleanupFunction } from '@tet/backend/plans/fiches/fiches.test-fixture';
import { axeTable } from '@tet/backend/plans/fiches/shared/models/axe.table';
import { onTestFinished } from 'vitest';
import { attachTestPlanToDemarchePcaet } from '../demarches-pcaet.test-fixture';
import { pcaetAvisTable } from '../shared/models/pcaet-avis.table';
import { pcaetDemandeAvisTable } from '../shared/models/pcaet-demande-avis.table';

describe('getDossierInstruction', () => {
  let app: INestApplication;
  let db: DatabaseService;
  let router: Awaited<ReturnType<typeof getTestRouter>>;
  let camille: AuthenticatedUser;
  let marie: AuthenticatedUser;
  let demarcheId: number;
  let deposanteCollectiviteId: number;
  let instructeurCollectiviteId: number;
  let demandeAvisId: number;

  // Un code propre à cette spec, dans l'espace réservé aux codes figés — une
  // lettre puis un chiffre. Voir `pickFreeRegionCode` pour les trois espaces.
  const REGION = 'G3';
  const DEPARTEMENT = 'G30';

  beforeAll(async () => {
    app = await getTestApp();
    db = await getTestDatabase(app);
    router = await getTestRouter(app);

    const deposante = await addTestCollectiviteAndUser(db, {
      user: { role: CollectiviteRole.ADMIN },
      // Le département est nécessaire au cas de la DDT ci-dessous : son
      // périmètre se lit sur le département, pas sur la région.
      collectivite: {
        regionCode: REGION,
        departementCode: DEPARTEMENT,
        nom: 'Agglo test consultation',
      },
    });
    marie = getAuthUserFromUserCredentials(deposante.user);
    deposanteCollectiviteId = deposante.collectivite.id;

    const dreal = await addTestCollectiviteAndUser(db, {
      user: { role: CollectiviteRole.ADMIN },
      collectivite: {
        type: 'dreal',
        regionCode: REGION,
        nom: 'DREAL test consultation',
      },
    });
    camille = getAuthUserFromUserCredentials(dreal.user);
    instructeurCollectiviteId = dreal.collectivite.id;

    const [demarche] = await db.db
      .insert(demarcheTable)
      .values({
        collectiviteId: deposante.collectivite.id,
        type: 'pcaet',
        titre: 'PCAET test consultation',
        status: 'transmis_pour_avis',
        transmittedAt: new Date().toISOString(),
        avisDeadlineAt: new Date(
          Date.now() + 30 * 24 * 3600 * 1000
        ).toISOString(),
      })
      .returning({ id: demarcheTable.id });
    demarcheId = demarche.id;

    const [demande] = await db.db
      .insert(pcaetDemandeAvisTable)
      .values({
        demarcheId,
        instructeurCollectiviteId: dreal.collectivite.id,
        source: 'seed',
      })
      .returning({ id: pcaetDemandeAvisTable.id });
    demandeAvisId = demande.id;

    return async () => {
      await db.db
        .delete(pcaetDemandeAvisTable)
        .where(eq(pcaetDemandeAvisTable.id, demandeAvisId));
      await db.db.delete(demarcheTable).where(eq(demarcheTable.id, demarcheId));
      await dreal.cleanup();
      await deposante.cleanup();
      await app.close();
    };
  });

  it("l'instructeur lit l'en-tête du dossier de la collectivité", async () => {
    const dossier = await router
      .createCaller({ user: camille })
      .demarches.pcaet.getDossierInstruction({ demandeAvisId });

    expect(dossier.demarcheId).toBe(demarcheId);
    expect(dossier.titre).toBe('PCAET test consultation');
    expect(dossier.status).toBe('transmis_pour_avis');
    expect(dossier.collectivite.nom).toBe('Agglo test consultation');
    expect(dossier.avisDeadlineAt).not.toBeNull();
    expect(dossier.createdAt).not.toBeNull();
    expect(dossier.modifiedAt).not.toBeNull();
    expect(dossier.launchedAt).toBeNull();
    expect(dossier.adoptedAt).toBeNull();
    expect(dossier.pilotes).toEqual([]);
  });

  it("expose la date d'adoption du PCAET", async () => {
    await db.db
      .update(demarcheTable)
      .set({ adoptedAt: '2026-11-11' })
      .where(eq(demarcheTable.id, demarcheId));
    onTestFinished(async () => {
      await db.db
        .update(demarcheTable)
        .set({ adoptedAt: null })
        .where(eq(demarcheTable.id, demarcheId));
    });

    const dossier = await router
      .createCaller({ user: camille })
      .demarches.pcaet.getDossierInstruction({ demandeAvisId });

    expect(dossier.adoptedAt).toBe('2026-11-11');
  });

  it("expose l'état de l'instruction, pas seulement le statut du dossier", async () => {
    const dossier = await router
      .createCaller({ user: camille })
      .demarches.pcaet.getDossierInstruction({ demandeAvisId });

    expect(dossier.status).toBe('transmis_pour_avis');
    expect(dossier.etat).toBe(PcaetDemandeAvisEtatEnum.A_TRAITER);
  });

  it('et le modèle documentaire servi par la base, dossier vide', async () => {
    const dossier = await router
      .createCaller({ user: camille })
      .demarches.pcaet.getDossierInstruction({ demandeAvisId });

    expect(dossier.documents.definitions.length).toBeGreaterThan(0);
    expect(dossier.documents.definitions.map((d) => d.id)).toContain(
      'pcaet_diagnostic'
    );
    expect(dossier.documents.documents).toEqual([]);
  });

  // L'instructeur n'a aucun droit sur les plans de la déposante : le programme
  // d'actions ne peut lui parvenir que par ce DTO.
  it('expose le programme d’actions rattaché, avec son nombre d’actions', async () => {
    const caller = router.createCaller({ user: camille });

    const avantRattachement =
      await caller.demarches.pcaet.getDossierInstruction({ demandeAvisId });
    expect(avantRattachement.plans).toEqual([]);

    const plan = await attachTestPlanToDemarchePcaet(db, {
      collectiviteId: deposanteCollectiviteId,
      demarcheId,
      nom: 'Programme d’actions consultable',
    });
    // Le plan appartient à la collectivité : sans ce nettoyage, il retiendrait
    // sa suppression dans le teardown de la suite.
    onTestFinished(async () => {
      await db.db
        .delete(demarchePlanActionTable)
        .where(eq(demarchePlanActionTable.planActionId, plan.id));
      await db.db.delete(axeTable).where(eq(axeTable.id, plan.id));
    });

    const dossier = await caller.demarches.pcaet.getDossierInstruction({
      demandeAvisId,
    });
    // Un plan fraîchement rattaché n'a ni sous-axe ni action : c'est l'état que
    // l'écran présente comme « plan vide ».
    expect(dossier.plans).toEqual([
      {
        id: plan.id,
        nom: 'Programme d’actions consultable',
        status: 'active',
        nbFiches: 0,
        fiches: [],
        axes: [],
      },
    ]);
  });

  it("compte les sous-actions rattachées au plan sans les lister à part dans l'arbre", async () => {
    const plan = await attachTestPlanToDemarchePcaet(db, {
      collectiviteId: deposanteCollectiviteId,
      demarcheId,
      nom: 'Programme d’actions avec sous-action',
    });
    const deposanteCaller = router.createCaller({ user: marie });
    const mere = await createFicheAndCleanupFunction({
      caller: deposanteCaller,
      ficheInput: {
        collectiviteId: deposanteCollectiviteId,
        titre: 'Action mère',
        axeId: plan.id,
      },
    });
    const sousAction = await createFicheAndCleanupFunction({
      caller: deposanteCaller,
      ficheInput: {
        collectiviteId: deposanteCollectiviteId,
        titre: 'Sous-action',
        parentId: mere.ficheId,
        axeId: plan.id,
      },
    });
    onTestFinished(async () => {
      await sousAction.ficheCleanup();
      await mere.ficheCleanup();
      await db.db
        .delete(demarchePlanActionTable)
        .where(eq(demarchePlanActionTable.planActionId, plan.id));
      await db.db.delete(axeTable).where(eq(axeTable.id, plan.id));
    });

    const dossier = await router
      .createCaller({ user: camille })
      .demarches.pcaet.getDossierInstruction({ demandeAvisId });

    const [contenu] = dossier.plans;
    expect(contenu.nbFiches).toBe(2);
    // La sous-action reste rangée sous sa mère : elle n'apparaît pas à part.
    expect(contenu.fiches).toEqual([
      { id: mere.ficheId, titre: 'Action mère' },
    ]);
  });

  // L'instructeur doit voir ce qui a déjà été rendu sur le dossier : c'est ce
  // qui l'informe, et ce qui retire le titre concerné de la finalisation.
  it('expose les avis déjà déposés sur la demande', async () => {
    const caller = router.createCaller({ user: camille });

    const avant = await caller.demarches.pcaet.getDossierInstruction({
      demandeAvisId,
    });
    expect(avant.avis).toEqual([]);

    const [avis] = await db.db
      .insert(pcaetAvisTable)
      .values({
        demandeAvisId,
        emetteurCollectiviteId: instructeurCollectiviteId,
        auTitreDe: 'prefet_region',
        fichierRefs: [buildRandomDocumentHash()],
        deposePar: camille.id,
        valideLe: new Date().toISOString(),
      })
      .returning({ id: pcaetAvisTable.id });
    onTestFinished(async () => {
      await db.db.delete(pcaetAvisTable).where(eq(pcaetAvisTable.id, avis.id));
    });

    const dossier = await caller.demarches.pcaet.getDossierInstruction({
      demandeAvisId,
    });
    expect(dossier.avis).toHaveLength(1);
    expect(dossier.avis[0]).toMatchObject({
      id: avis.id,
      auTitreDe: 'prefet_region',
    });
    expect(dossier.avis[0].valideLe).not.toBeNull();
  });

  /**
   * Un destinataire en lecture — la DDT ici — ne dépose aucun avis mais suit
   * l'instruction : il voit ce que les autres ont rendu, comme la collectivité
   * déposante le voit dans son étape aval. Un brouillon, lui, ne sort jamais de
   * l'espace de son auteur — ici celui du conseil régional, sur sa demande.
   */
  it('montre à un destinataire en lecture les avis validés des autres', async () => {
    const ddt = await addTestCollectiviteAndUser(db, {
      user: { role: CollectiviteRole.ADMIN },
      collectivite: {
        type: 'ddt',
        regionCode: REGION,
        departementCode: DEPARTEMENT,
        nom: 'DDT test consultation',
      },
    });
    const [demandeDdt] = await db.db
      .insert(pcaetDemandeAvisTable)
      .values({
        demarcheId,
        instructeurCollectiviteId: ddt.collectivite.id,
        source: 'seed',
      })
      .returning({ id: pcaetDemandeAvisTable.id });

    const region = await addTestCollectiviteAndUser(db, {
      user: { role: CollectiviteRole.ADMIN },
      collectivite: {
        type: 'region',
        regionCode: REGION,
        nom: 'Région test consultation',
      },
    });
    const [demandeRegion] = await db.db
      .insert(pcaetDemandeAvisTable)
      .values({
        demarcheId,
        instructeurCollectiviteId: region.collectivite.id,
        source: 'seed',
      })
      .returning({ id: pcaetDemandeAvisTable.id });

    const [valide] = await db.db
      .insert(pcaetAvisTable)
      .values({
        demandeAvisId,
        emetteurCollectiviteId: instructeurCollectiviteId,
        auTitreDe: 'prefet_region',
        fichierRefs: [buildRandomDocumentHash()],
        deposePar: camille.id,
        valideLe: new Date().toISOString(),
      })
      .returning({ id: pcaetAvisTable.id });
    const [brouillon] = await db.db
      .insert(pcaetAvisTable)
      .values({
        demandeAvisId: demandeRegion.id,
        emetteurCollectiviteId: region.collectivite.id,
        auTitreDe: 'president_region',
      })
      .returning({ id: pcaetAvisTable.id });

    onTestFinished(async () => {
      await db.db
        .delete(pcaetAvisTable)
        .where(inArray(pcaetAvisTable.id, [valide.id, brouillon.id]));
      await db.db
        .delete(pcaetDemandeAvisTable)
        .where(
          inArray(pcaetDemandeAvisTable.id, [demandeDdt.id, demandeRegion.id])
        );
      await region.cleanup();
      await ddt.cleanup();
    });

    const dossier = await router
      .createCaller({ user: getAuthUserFromUserCredentials(ddt.user) })
      .demarches.pcaet.getDossierInstruction({
        demandeAvisId: demandeDdt.id,
      });

    // Rien à elle : la DDT ne dépose aucun avis, et aucun titre ne lui est
    // proposé.
    expect(dossier.avis).toEqual([]);
    expect(dossier.titresDeposables).toEqual([]);

    // L'avis validé de la DREAL, et lui seul : le brouillon du conseil régional
    // n'est pas encore un avis.
    expect(dossier.avisAutresDestinataires).toHaveLength(1);
    expect(dossier.avisAutresDestinataires[0]).toMatchObject({
      id: valide.id,
      demandeAvisId,
      auTitreDe: 'prefet_region',
    });
    expect(
      dossier.avisAutresDestinataires.map(({ auTitreDe }) => auTitreDe)
    ).not.toContain('president_region');
  });

  /**
   * Le défaut corrigé : une DDT lisait « Pas d'avis déposé » sur un dossier dont
   * tous les avis étaient rendus, parce que l'état se calculait sur sa propre
   * demande — vide par nature, et dont le délai finit par passer.
   */
  it('dit le dossier instruit à un destinataire en lecture quand tous les avis sont rendus', async () => {
    const ddt = await addTestCollectiviteAndUser(db, {
      user: { role: CollectiviteRole.ADMIN },
      collectivite: {
        type: 'ddt',
        regionCode: REGION,
        departementCode: DEPARTEMENT,
        nom: 'DDT test etat dossier',
      },
    });
    const [demandeDdt] = await db.db
      .insert(pcaetDemandeAvisTable)
      .values({
        demarcheId,
        instructeurCollectiviteId: ddt.collectivite.id,
        source: 'seed',
      })
      .returning({ id: pcaetDemandeAvisTable.id });

    const caller = router.createCaller({
      user: getAuthUserFromUserCredentials(ddt.user),
    });

    // Aucun avis encore : le dossier est bien en cours d'instruction.
    const avant = await caller.demarches.pcaet.getDossierInstruction({
      demandeAvisId: demandeDdt.id,
    });
    expect(avant.etat).toBe(PcaetDemandeAvisEtatEnum.A_TRAITER);
    expect(avant.instruitLe).toBeNull();

    // Le titre de la DREAL, seule saisie pour avis sur ce dossier.
    const rendus = await db.db
      .insert(pcaetAvisTable)
      .values({
        demandeAvisId,
        emetteurCollectiviteId: instructeurCollectiviteId,
        auTitreDe: 'prefet_region',
        fichierRefs: [buildRandomDocumentHash()],
        deposePar: camille.id,
        valideLe: new Date().toISOString(),
      })
      .returning({ id: pcaetAvisTable.id });

    onTestFinished(async () => {
      await db.db.delete(pcaetAvisTable).where(
        inArray(
          pcaetAvisTable.id,
          rendus.map(({ id }) => id)
        )
      );
      await db.db
        .delete(pcaetDemandeAvisTable)
        .where(eq(pcaetDemandeAvisTable.id, demandeDdt.id));
      await ddt.cleanup();
    });

    const apres = await caller.demarches.pcaet.getDossierInstruction({
      demandeAvisId: demandeDdt.id,
    });
    expect(apres.etat).toBe(PcaetDemandeAvisEtatEnum.AVIS_RENDU);
    expect(apres.instruitLe).not.toBeNull();
  });

  it("ne dit le dossier instruit qu'une fois son titre rendu", async () => {
    const caller = router.createCaller({ user: camille });

    // Rien de rendu : l'instructeur a encore son avis à produire, et son
    // échéance reste l'information utile.
    const avant = await caller.demarches.pcaet.getDossierInstruction({
      demandeAvisId,
    });
    expect(avant.instruitLe).toBeNull();

    const [avis] = await db.db
      .insert(pcaetAvisTable)
      .values({
        demandeAvisId,
        emetteurCollectiviteId: instructeurCollectiviteId,
        auTitreDe: 'prefet_region',
        fichierRefs: [buildRandomDocumentHash()],
        deposePar: camille.id,
        valideLe: new Date().toISOString(),
      })
      .returning({ id: pcaetAvisTable.id });
    onTestFinished(async () => {
      await db.db.delete(pcaetAvisTable).where(eq(pcaetAvisTable.id, avis.id));
    });

    const complet = await caller.demarches.pcaet.getDossierInstruction({
      demandeAvisId,
    });
    expect(complet.instruitLe).not.toBeNull();
  });

  /**
   * Un dépôt en élaboration se lit par sa démarche, au titre du périmètre : il
   * n'a encore saisi personne. Le service y lit un dossier sans saisine — donc
   * sans état, sans titre à rendre et sans avis.
   */
  describe('par démarche, pour un dépôt en élaboration', () => {
    let enElaborationId: number;
    let demarcheEnElaborationId: number;
    let cleanupEnElaboration: () => Promise<void>;

    beforeAll(async () => {
      // Une seconde collectivité : `demarche_active_unique` n'autorise qu'un
      // dossier actif par collectivité, et la première a le sien transmis.
      const enElaboration = await addTestCollectiviteAndUser(db, {
        user: { role: CollectiviteRole.ADMIN },
        collectivite: {
          regionCode: REGION,
          departementCode: DEPARTEMENT,
          nom: 'Agglo test elaboration',
        },
      });
      cleanupEnElaboration = enElaboration.cleanup;
      enElaborationId = enElaboration.collectivite.id;

      const [demarche] = await db.db
        .insert(demarcheTable)
        .values({
          collectiviteId: enElaborationId,
          type: 'pcaet',
          titre: 'PCAET test elaboration',
          status: 'en_elaboration',
        })
        .returning({ id: demarcheTable.id });
      demarcheEnElaborationId = demarche.id;

      return async () => {
        await db.db
          .delete(demarcheTable)
          .where(eq(demarcheTable.id, demarcheEnElaborationId));
        await cleanupEnElaboration();
      };
    });

    it("l'instructrice lit le dépôt tel qu'il est, sans saisine", async () => {
      const dossier = await router
        .createCaller({ user: camille })
        .demarches.pcaet.getDossierInstruction({
          demarcheId: demarcheEnElaborationId,
        });

      expect(dossier.demarcheId).toBe(demarcheEnElaborationId);
      expect(dossier.demandeAvisId).toBeNull();
      expect(dossier.status).toBe('en_elaboration');
      expect(dossier.etat).toBeNull();
      expect(dossier.instruitLe).toBeNull();
      expect(dossier.titresDeposables).toEqual([]);
      expect(dossier.avis).toEqual([]);
      expect(dossier.avisAutresDestinataires).toEqual([]);
      expect(dossier.collectivite.nom).toBe('Agglo test elaboration');
      expect(dossier.documents.definitions.length).toBeGreaterThan(0);
    });

    it("refuse l'agente de la collectivité déposante", async () => {
      await expect(
        router
          .createCaller({ user: marie })
          .demarches.pcaet.getDossierInstruction({
            demarcheId: demarcheEnElaborationId,
          })
      ).rejects.toThrow();
    });

    // Passé la transmission, c'est la saisine qui ouvre le dossier : la clé par
    // démarche ne doit pas rouvrir ce qu'elle garde.
    it('refuse la clé par démarche sur un dossier transmis', async () => {
      await expect(
        router
          .createCaller({ user: camille })
          .demarches.pcaet.getDossierInstruction({ demarcheId })
      ).rejects.toThrow();
    });

    it('refuse une démarche inconnue', async () => {
      await expect(
        router
          .createCaller({ user: camille })
          .demarches.pcaet.getDossierInstruction({ demarcheId: 999999999 })
      ).rejects.toThrow();
    });
  });

  it("refuse l'agente de la collectivité déposante", async () => {
    await expect(
      router
        .createCaller({ user: marie })
        .demarches.pcaet.getDossierInstruction({ demandeAvisId })
    ).rejects.toThrow();
  });

  it('refuse une demande inconnue', async () => {
    await expect(
      router
        .createCaller({ user: camille })
        .demarches.pcaet.getDossierInstruction({ demandeAvisId: 999999999 })
    ).rejects.toThrow();
  });
});
