import { expect } from '@playwright/test';
import { ReferentielId } from '@tet/domain/referentiels';
import { PersonnalisationPom } from '../../collectivite/personnalisations/personnalisation.pom';
import { testWithReferentiels as test } from '../referentiels.fixture';

const referentiel: ReferentielId = 'cae';
const equipeProjetReferentiel: ReferentielId = 'eci';
const equipeProjetActionId = 'eci_1.1.3.1';

test.describe('Checklist audit-labellisation - rafraîchissement après modification', () => {
  test.beforeEach(async ({ page, collectivites }) => {
    const { collectivite, user } = await collectivites.addCollectiviteAndUser({
      userArgs: { autoLogin: true },
    });
    await user.precomputeReferentielSnapshot(collectivite.data.id, referentiel);
    await user.precomputeReferentielSnapshot(
      collectivite.data.id,
      equipeProjetReferentiel
    );
    await page.goto('/');
  });

  test('La désactivation de 3.2.0 par personnalisation retire le critère SPASER sans rechargement', async ({
    page,
    auditLabellisationPom,
    referentielScoresPom,
    collectivites,
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    referentiels, // déclenche le cleanup des audits créés par la checklist
  }) => {
    const collectivite = collectivites.getCollectivite();

    // Empêche les 30 secondes de fraîcheur du cache d'expirer pendant le test :
    // seul le rafraîchissement après sauvegarde doit retirer le critère.
    await page.clock.setFixedTime(new Date());
    await auditLabellisationPom.goto(collectivite.data.id, 'eci');

    const row = auditLabellisationPom.checklistRow(/SPASER/);
    await expect(row.getByLabel('Critère non atteint')).toBeVisible();

    await row.hover();
    await row.getByRole('link', { name: 'Voir la mesure' }).click();
    await page.getByRole('link', { name: 'Répondre aux questions' }).click();

    const persoPom = new PersonnalisationPom(page);
    await persoPom.expectThematiquesVisible();
    // La règle du référentiel ECI de test désactive 3.2.0 pour SPASER = OUI.
    await persoPom.repondreQuestionBinaire('SPASER', 'Oui');

    await page.goBack();
    await expect(
      referentielScoresPom.getSousActionAvancementBadgeLocator('3.2.0')
    ).toHaveText('Non concerné');

    // Retour SPA : un reload recréerait le cache et masquerait la régression.
    await page.goBack();
    await expect(auditLabellisationPom.title).toBeVisible();
    await expect(
      auditLabellisationPom.checklistRow(/Mettre en place une équipe projet/i)
    ).toBeVisible();
    await expect(row).toHaveCount(0);
  });

  test("Passer une mesure à Fait depuis sa page met à jour l'icône du critère au retour sur la checklist", async ({
    page,
    auditLabellisationPom,
    referentielScoresPom,
    collectivites,
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    referentiels, // déclenche le cleanup des action_statut (FK action_statut.modified_by → user)
  }) => {
    const collectivite = collectivites.getCollectivite();

    await auditLabellisationPom.goto(collectivite.data.id, referentiel);

    const row = auditLabellisationPom.checklistRow(
      /Être en conformité.+PCAET/i
    );
    await expect(row.getByLabel('Critère non atteint')).toBeVisible();

    // Navigation SPA vers la page de la mesure (le CTA est révélé au survol)
    await row.hover();
    await row.getByRole('link', { name: 'Voir la mesure' }).click();

    // Le critère PCAET (1.1.2.0.1) n'est pas évalué sur la tâche elle-même
    // mais sur son parent sous-action 1.1.2.0 dès que ce dernier a une
    // avancement (cf. get-labellisation.service.ts : branche `parent.score`).
    // 1.1.2.0 a deux tâches (PCAET 1.1.2.0.1 + BGES 1.1.2.0.2) ; il faut donc
    // passer les deux à « Fait » pour que le parent atteigne 100 % et que le
    // critère devienne atteint. Le lien « Voir la mesure » porte le hash du
    // critère, la sous-action est donc déjà dépliée à l'arrivée.
    await referentielScoresPom.updateTacheAvancement('1.1.2.0.1', 'fait');
    await referentielScoresPom.updateTacheAvancement('1.1.2.0.2', 'fait');

    // Retour SPA sur la checklist (sans `reload`) : la mise à jour du statut
    // depuis la page mesure invalide `getParcours`, donc l'icône du critère
    // doit refléter le nouveau statut au retour.
    await page.goBack();
    await expect(row.getByLabel('Critère atteint')).toBeVisible({
      timeout: 15_000,
    });
  });

  test('Passer la mesure de statut « Mettre en place une équipe projet » à Fait fait basculer son critère à atteint', async ({
    auditLabellisationPom,
    collectivites,
    referentiels,
  }) => {
    const collectivite = collectivites.getCollectivite();
    const user = collectivite.getUser(0);

    await auditLabellisationPom.goto(
      collectivite.data.id,
      equipeProjetReferentiel
    );

    const row = auditLabellisationPom.checklistRow(
      /Mettre en place une équipe projet/i
    );
    await expect(row.getByLabel('Critère non atteint')).toBeVisible();

    await referentiels.updateActionStatut(user, {
      collectiviteId: collectivite.data.id,
      actionId: equipeProjetActionId,
      statut: 'fait',
    });

    await auditLabellisationPom.goto(
      collectivite.data.id,
      equipeProjetReferentiel
    );
    await expect(row.getByLabel('Critère atteint')).toBeVisible({
      timeout: 15_000,
    });
  });
});
