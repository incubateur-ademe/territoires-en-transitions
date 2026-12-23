import { expect } from '@playwright/test';
import { PCAET_PLAN_TYPE_KEY } from '@tet/domain/demarches';
import assert from 'node:assert/strict';
import { test } from 'tests/main.fixture';

test.describe("Édition d'un plan d'action", () => {
  test('propose une reconnexion sans fermer la modale ni rejouer la duplication', async ({
    page,
    collectivites,
    plans,
    editPlanPom,
  }) => {
    const { collectivite, user } = await collectivites.addCollectiviteAndUser({
      userArgs: { role: 'admin', autoLogin: true },
    });
    const collectiviteId = collectivite.data.id;
    const planId = await plans.create(user, {
      nom: 'Plan de suivi',
      collectiviteId,
    });
    const url = editPlanPom.getPlanUrl(collectiviteId, planId);
    await editPlanPom.goto(collectiviteId, planId);
    await page.getByTestId('plans.plan.menu').click();
    await page
      .getByRole('button', { name: 'Dupliquer le plan', exact: true })
      .click();
    const dialog = page.getByRole('dialog', { name: 'Dupliquer le plan' });
    const name = dialog.getByRole('textbox');
    const duplicate = dialog.getByRole('button', {
      name: 'Dupliquer',
      exact: true,
    });
    const draft = 'Copie en cours de saisie';
    await name.fill(draft);

    const denied = (errorKey: string) => ({
      status: 401,
      json: {
        error: {
          code: -32001,
          message: 'Accès refusé',
          data: { code: 'UNAUTHORIZED', errorKey },
        },
      },
    });
    let attempts = 0;
    await page.route('**/trpc/plans.plans.duplicate*', (route) => {
      attempts++;
      return route.fulfill(
        denied(attempts === 1 ? 'UNAUTHORIZED' : 'AUTHENTICATION_REQUIRED')
      );
    });
    await duplicate.click();
    await expect(
      page.getByText("Erreur lors de l'enregistrement", { exact: true })
    ).toBeVisible();
    await expect(page.getByTestId('auth.reconnexion')).toHaveCount(0);

    await duplicate.click();
    const prompt = dialog.getByTestId('auth.reconnexion');
    await prompt.getByRole('button', { name: 'Fermer' }).click();
    await expect(prompt).toHaveCount(0);
    await expect(name).toHaveValue(draft);

    // Au retour sur l'onglet, la vérification des droits échoue elle aussi.
    await page.route('**/trpc/plans.plans.getCreationCapabilities*', (route) =>
      route.fulfill(denied('AUTHENTICATION_REQUIRED'))
    );
    await page.evaluate(() =>
      window.dispatchEvent(new Event('visibilitychange'))
    );
    const signIn = prompt.getByRole('button', { name: 'Se connecter' });
    await signIn.focus();
    await expect(signIn).toBeFocused();
    await expect(name).toHaveValue(draft);
    await expect(page).toHaveURL(url);
    await user.logout();
    await page.keyboard.press('Enter');
    await expect(page).toHaveURL(
      `/login?redirect_to=${encodeURIComponent(url)}`
    );
    expect(attempts).toBe(2);
  });

  test('Conserver le type existant et son édition après fermeture de la création', async ({
    page,
    collectivites,
    plans,
    editPlanPom,
  }) => {
    const { collectivite, user } = await collectivites.addCollectiviteAndUser({
      userArgs: { autoLogin: true },
    });
    const types = await user.getTrpcClient().plans.plans.listTypes.query();
    // Les capacités UI sont communes aux types ; le flag serveur est testé en backend.
    const type = types.find(
      (type) =>
        type.categorie === PCAET_PLAN_TYPE_KEY.categorie &&
        type.type === PCAET_PLAN_TYPE_KEY.type
    );
    assert(type);
    const planId = await plans.create(user, {
      collectiviteId: collectivite.data.id,
      nom: 'Plan existant',
      typeId: type.id,
    });
    await page.route('**/trpc/plans.plans.getCreationCapabilities*', (route) =>
      route.fulfill({
        json: { result: { data: { unavailableTypeIds: [type.id] } } },
      })
    );
    await editPlanPom.goto(collectivite.data.id, planId);
    await editPlanPom.editPlanNom('Plan toujours modifiable');
    await editPlanPom.expectPlanTitle('Plan toujours modifiable');
    await editPlanPom.expectPlanType(type.type);
    await page.getByTestId('plan-header-type').click();
    await expect(page.getByTestId(String(type.id))).toBeEnabled();
    await page.keyboard.press('Escape');
    await editPlanPom.expectPlanType(type.type);
    await page.getByTestId('plans.plan.menu').click();
    const duplicate = page.getByRole('button', {
      name: 'Dupliquer le plan',
      exact: true,
    });
    await expect(duplicate).toBeDisabled();
    await duplicate.hover({ force: true });
    await expect(page.getByRole('tooltip')).toContainText(
      'La création de plans de ce type est temporairement désactivée.'
    );
    await page.keyboard.press('Escape');

    await editPlanPom.editPlanType('Plan Mobilité');
    await editPlanPom.expectPlanType('Plan Mobilité');
    await page.getByTestId('plan-header-type').click();
    await expect(page.getByTestId(String(type.id))).toBeDisabled();
  });

  test('Bloquer la duplication si la création ferme pendant la saisie, puis permettre sa réouverture', async ({
    page,
    collectivites,
    plans,
    editPlanPom,
  }) => {
    const { collectivite, user } = await collectivites.addCollectiviteAndUser({
      userArgs: { autoLogin: true },
    });
    const types = await user.getTrpcClient().plans.plans.listTypes.query();
    const type = types.find(
      (type) =>
        type.categorie === PCAET_PLAN_TYPE_KEY.categorie &&
        type.type === PCAET_PLAN_TYPE_KEY.type
    );
    assert(type);
    const planId = await plans.create(user, {
      collectiviteId: collectivite.data.id,
      nom: 'Plan à dupliquer',
      typeId: type.id,
    });
    let unavailableTypeIds: number[] = [];
    await page.route('**/trpc/plans.plans.getCreationCapabilities*', (route) =>
      route.fulfill({ json: { result: { data: { unavailableTypeIds } } } })
    );
    await editPlanPom.goto(collectivite.data.id, planId);
    await page.getByTestId('plans.plan.menu').click();
    await page
      .getByRole('button', { name: 'Dupliquer le plan', exact: true })
      .click();
    const dialog = page.getByRole('dialog', { name: 'Dupliquer le plan' });
    const duplicate = dialog.getByRole('button', {
      name: 'Dupliquer',
      exact: true,
    });
    await expect(duplicate).toBeEnabled();

    unavailableTypeIds = [type.id];
    await page.evaluate(() =>
      window.dispatchEvent(new Event('visibilitychange'))
    );
    await expect(duplicate).toBeDisabled();
    await duplicate.hover({ force: true });
    await expect(page.getByRole('tooltip')).toContainText(
      'La création de plans de ce type est temporairement désactivée.'
    );

    unavailableTypeIds = [];
    await page.evaluate(() =>
      window.dispatchEvent(new Event('visibilitychange'))
    );
    await expect(duplicate).toBeEnabled();
    await duplicate.click();
    await expect(page).not.toHaveURL(new RegExp(`/plans/${planId}$`));
    await editPlanPom.expectPlanType(type.type);
  });

  test("Éditer le nom d'un plan", async ({
    collectivites,
    plans,
    editPlanPom,
  }) => {
    const { collectivite, user } = await collectivites.addCollectiviteAndUser({
      userArgs: { autoLogin: true },
    });

    const planNomInitial = 'Plan initial';
    const planNomModifie = 'Plan modifié';

    const planId = await plans.create(user, {
      nom: planNomInitial,
      collectiviteId: collectivite.data.id,
    });

    await editPlanPom.goto(collectivite.data.id, planId);
    await editPlanPom.expectPlanTitle(planNomInitial);

    await editPlanPom.editPlanNom(planNomModifie);
    await editPlanPom.expectPlanTitle(planNomModifie);
  });

  test("Éditer le type d'un plan", async ({
    collectivites,
    plans,
    editPlanPom,
  }) => {
    const { collectivite, user } = await collectivites.addCollectiviteAndUser({
      userArgs: { autoLogin: true },
    });

    const planNom = 'Plan avec type modifiable';
    const planTypeInitial = 'Plan Climat Air Énergie Territorial';
    const planTypeModifie = 'Plan Eau';

    const planId = await plans.create(user, {
      nom: planNom,
      collectiviteId: collectivite.data.id,
    });

    await editPlanPom.goto(collectivite.data.id, planId);
    await editPlanPom.expectPlanTitle(planNom);

    // Ajouter un type initial
    await editPlanPom.editPlanType(planTypeInitial);
    await editPlanPom.expectPlanType(planTypeInitial);

    // Modifier le type
    await editPlanPom.editPlanType(planTypeModifie);
    await editPlanPom.expectPlanType(planTypeModifie);
  });

  test("Ajouter une fiche action à un plan et modifier son titre depuis l'aperçu", async ({
    page,
    collectivites,
    plans,
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    fiches, // pour enregistrer le cleanup des fiches
    editPlanPom,
    ficheCardPom,
  }) => {
    const { collectivite, user } = await collectivites.addCollectiviteAndUser({
      userArgs: { autoLogin: true },
    });

    const planNom = 'Plan avec fiche';

    const planId = await plans.create(user, {
      nom: planNom,
      collectiviteId: collectivite.data.id,
    });

    await editPlanPom.goto(collectivite.data.id, planId);
    await editPlanPom.expectPlanTitle(planNom);

    await editPlanPom.addFiche();

    await ficheCardPom.expectSansTitre();
    await ficheCardPom.expectStatut('À venir');

    await ficheCardPom.edit();
    const modal = page.getByTestId('ModifierFicheModale');
    const titre = 'Rénover les bâtiments communaux';
    await modal.getByTestId('FicheNomInput').fill(titre);
    const updateResponse = page.waitForResponse(
      (response) =>
        response.request().method() === 'POST' &&
        response.url().includes('/trpc/plans.fiches.update')
    );
    await modal.getByRole('button', { name: 'Valider' }).click();
    expect((await updateResponse).ok()).toBe(true);
    await expect(modal).toBeHidden();
    await ficheCardPom.expectTitre(titre);

    await page.reload();
    await ficheCardPom.expectTitre(titre);
    await ficheCardPom.expectStatut('À venir');
  });

  test("Éditer le pilote et le référent d'un plan", async ({
    page,
    collectivites,
    plans,
    fiches,
    editPlanPom,
    personneTags,
  }) => {
    const { collectivite, user } = await collectivites.addCollectiviteAndUser({
      userArgs: { autoLogin: true },
    });

    const planNom = 'Plan avec pilote et référent modifiables';

    const planId = await plans.create(user, {
      nom: planNom,
      collectiviteId: collectivite.data.id,
    });

    await fiches.create(user, [
      { collectiviteId: collectivite.data.id, axeId: planId, titre: 'Action' },
    ]);

    const piloteTag = await personneTags.createPersonneTag({
      collectiviteId: collectivite.data.id,
      nom: 'Jean Dupont - Pilote',
    });

    const referentTag = await personneTags.createPersonneTag({
      collectiviteId: collectivite.data.id,
      nom: 'Marie Martin - Référente',
    });

    await editPlanPom.goto(collectivite.data.id, planId);
    await editPlanPom.expectPlanTitle(planNom);

    // Ajouter un pilote et un référent initiaux
    await editPlanPom.editPlanPilote(piloteTag.nom);
    await editPlanPom.editPlanReferent(referentTag.nom);
    await editPlanPom.expectPiloteExists(piloteTag.nom);
    await editPlanPom.expectReferentExists(referentTag.nom);

    await test.step('Distinguer les comptes dans le filtre "Personne pilote"', async () => {
      await page.getByRole('button', { name: 'Filtrer' }).click();
      await page.getByTestId('plans.filtres.pilotes').click();
      const options = page.getByTestId('plans.filtres.pilotes-options');
      const membre = options.getByTestId(user.data.id);
      await expect(
        membre.locator('.ri-user-follow-line.text-success-1')
      ).toBeVisible();

      for (const name of [piloteTag.nom, 'Sans pilote']) {
        const option = options.getByRole('button', { name, exact: true });
        await expect(option).toBeVisible();
        await expect(option.locator('.ri-user-follow-line')).toHaveCount(0);
      }
    });
  });

  test("Ouvrir tous les axes/sous-axes d'un plan", async ({
    collectivites,
    plans,
    editPlanPom,
    editAxePom,
  }) => {
    const { collectivite, user } = await collectivites.addCollectiviteAndUser({
      userArgs: { autoLogin: true },
    });

    const planNom = 'Plan avec axes et sous-axes';
    const axe1Nom = 'Axe 1';
    const axe2Nom = 'Axe 2';
    const sousAxe1Nom = 'Sous-axe 1.1';
    const sousAxe2Nom = 'Sous-axe 1.2';

    const planId = await plans.create(user, {
      nom: planNom,
      collectiviteId: collectivite.data.id,
    });

    // Créer deux axes de niveau 1
    const axe1Id = await plans.createAxe(user, {
      nom: axe1Nom,
      collectiviteId: collectivite.data.id,
      planId,
      parent: planId,
    });

    await plans.createAxe(user, {
      nom: axe2Nom,
      collectiviteId: collectivite.data.id,
      planId,
      parent: planId,
    });

    // Créer deux sous-axes sous l'axe 1
    await plans.createAxe(user, {
      nom: sousAxe1Nom,
      collectiviteId: collectivite.data.id,
      planId,
      parent: axe1Id,
    });

    await plans.createAxe(user, {
      nom: sousAxe2Nom,
      collectiviteId: collectivite.data.id,
      planId,
      parent: axe1Id,
    });

    await editPlanPom.goto(collectivite.data.id, planId);
    await editPlanPom.expectPlanTitle(planNom);

    // Vérifier que le bouton existe et affiche "Fermer" (tous les axes sont fermés, cliquer va les ouvrir)
    await editPlanPom.expectToggleAllAxesButtonShowsClose();

    // Vérifier que les axes sont fermés initialement
    await editAxePom.expectAxeIsClosed(axe1Nom);
    await editAxePom.expectAxeIsClosed(axe2Nom);

    // Cliquer sur le bouton pour ouvrir tous les axes
    await editPlanPom.toggleAllAxes();

    // Vérifier que le bouton affiche maintenant "Ouvrir" (tous les axes sont ouverts, cliquer va les fermer)
    await editPlanPom.expectToggleAllAxesButtonShowsOpen();

    // Vérifier que tous les axes sont maintenant ouverts
    await editAxePom.expectAxeIsOpen(axe1Nom);
    await editAxePom.expectAxeIsOpen(axe2Nom);

    // Vérifier que les sous-axes sont visibles (car leur parent est ouvert)
    await editAxePom.expectAxeIsVisible(sousAxe1Nom);
    await editAxePom.expectAxeIsVisible(sousAxe2Nom);
  });

  test("Fermer tous les axes/sous-axes d'un plan", async ({
    collectivites,
    plans,
    editPlanPom,
    editAxePom,
  }) => {
    const { collectivite, user } = await collectivites.addCollectiviteAndUser({
      userArgs: { autoLogin: true },
    });

    const planNom = 'Plan avec axes à fermer';
    const axe1Nom = 'Axe 1';
    const axe2Nom = 'Axe 2';
    const sousAxe1Nom = 'Sous-axe 1.1';

    const planId = await plans.create(user, {
      nom: planNom,
      collectiviteId: collectivite.data.id,
    });

    // Créer deux axes de niveau 1
    const axe1Id = await plans.createAxe(user, {
      nom: axe1Nom,
      collectiviteId: collectivite.data.id,
      planId,
      parent: planId,
    });

    await plans.createAxe(user, {
      nom: axe2Nom,
      collectiviteId: collectivite.data.id,
      planId,
      parent: planId,
    });

    // Créer un sous-axe sous l'axe 1
    await plans.createAxe(user, {
      nom: sousAxe1Nom,
      collectiviteId: collectivite.data.id,
      planId,
      parent: axe1Id,
    });

    await editPlanPom.goto(collectivite.data.id, planId);
    await editPlanPom.expectPlanTitle(planNom);

    // Ouvrir tous les axes d'abord
    await editPlanPom.toggleAllAxes();
    await editPlanPom.expectToggleAllAxesButtonShowsOpen();
    await editAxePom.expectAxeIsOpen(axe1Nom);
    await editAxePom.expectAxeIsOpen(axe2Nom);

    // Cliquer sur le bouton pour fermer tous les axes
    await editPlanPom.toggleAllAxes();

    // Vérifier que le bouton affiche maintenant "Fermer" (tous les axes sont fermés)
    await editPlanPom.expectToggleAllAxesButtonShowsClose();

    // Vérifier que tous les axes sont maintenant fermés
    await editAxePom.expectAxeIsClosed(axe1Nom);
    await editAxePom.expectAxeIsClosed(axe2Nom);
  });

  test("Basculer l'état d'ouverture/fermeture de tous les axes plusieurs fois", async ({
    collectivites,
    plans,
    editPlanPom,
    editAxePom,
  }) => {
    const { collectivite, user } = await collectivites.addCollectiviteAndUser({
      userArgs: { autoLogin: true },
    });

    const planNom = 'Plan avec basculement multiple';
    const axe1Nom = 'Axe 1';
    const axe2Nom = 'Axe 2';
    const sousAxe1Nom = 'Sous-axe 1.1';
    const sousAxe2Nom = 'Sous-axe 1.2';

    const planId = await plans.create(user, {
      nom: planNom,
      collectiviteId: collectivite.data.id,
    });

    // Créer deux axes de niveau 1
    const axe1Id = await plans.createAxe(user, {
      nom: axe1Nom,
      collectiviteId: collectivite.data.id,
      planId,
      parent: planId,
    });

    await plans.createAxe(user, {
      nom: axe2Nom,
      collectiviteId: collectivite.data.id,
      planId,
      parent: planId,
    });

    // Créer deux sous-axes sous l'axe 1
    await plans.createAxe(user, {
      nom: sousAxe1Nom,
      collectiviteId: collectivite.data.id,
      planId,
      parent: axe1Id,
    });

    await plans.createAxe(user, {
      nom: sousAxe2Nom,
      collectiviteId: collectivite.data.id,
      planId,
      parent: axe1Id,
    });

    await editPlanPom.goto(collectivite.data.id, planId);
    await editPlanPom.expectPlanTitle(planNom);

    // État initial : tous fermés
    await editPlanPom.expectToggleAllAxesButtonShowsClose();
    await editAxePom.expectAxeIsClosed(axe1Nom);
    await editAxePom.expectAxeIsClosed(axe2Nom);

    // Première bascule : ouvrir tous
    await editPlanPom.toggleAllAxes();
    await editPlanPom.expectToggleAllAxesButtonShowsOpen();
    await editAxePom.expectAxeIsOpen(axe1Nom);
    await editAxePom.expectAxeIsOpen(axe2Nom);

    // Deuxième bascule : fermer tous
    await editPlanPom.toggleAllAxes();
    await editPlanPom.expectToggleAllAxesButtonShowsClose();
    await editAxePom.expectAxeIsClosed(axe1Nom);
    await editAxePom.expectAxeIsClosed(axe2Nom);

    // Troisième bascule : ouvrir tous à nouveau
    await editPlanPom.toggleAllAxes();
    await editPlanPom.expectToggleAllAxesButtonShowsOpen();
    await editAxePom.expectAxeIsOpen(axe1Nom);
    await editAxePom.expectAxeIsOpen(axe2Nom);
    await editAxePom.expectAxeIsVisible(sousAxe1Nom);
    await editAxePom.expectAxeIsVisible(sousAxe2Nom);
  });

  test("Modifier les options d'affichage d'un plan", async ({
    collectivites,
    plans,
    fiches,
    indicateurs,
    editPlanPom,
    editAxePom,
  }) => {
    const { collectivite, user } = await collectivites.addCollectiviteAndUser({
      userArgs: { autoLogin: true },
    });

    const planNom = "Plan avec options d'affichage";
    const axeAvecDescription = 'Axe avec description';
    const axeAvecIndicateurs = 'Axe avec indicateurs';
    const axeAvecActionsNom = 'Axe avec actions';
    const description = "Description de test pour l'axe";
    const indicateurTitre = 'Indicateur de test';

    // Créer un plan
    const planId = await plans.create(user, {
      nom: planNom,
      collectiviteId: collectivite.data.id,
    });

    // Créer un indicateur personnalisé
    const indicateurId = await indicateurs.create(user, {
      collectiviteId: collectivite.data.id,
      titre: indicateurTitre,
      unite: 'km',
    });

    // Créer les axes avec leurs contenus
    await plans.createAxe(user, {
      nom: axeAvecDescription,
      description,
      collectiviteId: collectivite.data.id,
      planId,
      parent: planId,
    });

    await plans.createAxe(user, {
      nom: axeAvecIndicateurs,
      collectiviteId: collectivite.data.id,
      planId,
      parent: planId,
      indicateurs: [{ id: indicateurId }],
    });

    const axeAvecActionsId = await plans.createAxe(user, {
      nom: axeAvecActionsNom,
      collectiviteId: collectivite.data.id,
      planId,
      parent: planId,
    });
    await fiches.create(user, [
      {
        collectiviteId: collectivite.data.id,
        titre: 'Fiche de test',
        axeId: axeAvecActionsId,
      },
    ]);

    await editPlanPom.goto(collectivite.data.id, planId);
    await editPlanPom.expectPlanTitle(planNom);

    // Ouvrir les axes pour voir leur contenu
    await editPlanPom.toggleAllAxes();

    // Vérifier que les contenus sont présents
    await editAxePom.expectDescriptionContains(axeAvecDescription, description);
    await editAxePom.expectIndicateurLinkedToAxe(
      axeAvecIndicateurs,
      indicateurTitre
    );
    await editAxePom.expectIndicateursChartVisible(axeAvecIndicateurs);
    await editPlanPom.expectFicheExists('Fiche de test');

    // Vérifier que toutes les options sont cochées par défaut
    await editPlanPom.expectPlanDisplayOptionIsChecked('Description');
    await editPlanPom.expectPlanDisplayOptionIsChecked('Indicateurs');
    await editPlanPom.expectPlanDisplayOptionIsChecked(
      'Graphique des indicateurs'
    );
    await editPlanPom.expectPlanDisplayOptionIsChecked('Actions');

    // Vérifier que les sections sont visibles par défaut
    await editAxePom.expectDescriptionSectionVisible(
      axeAvecDescription,
      description
    );
    await editAxePom.expectIndicateursSectionVisible(axeAvecIndicateurs);
    await editAxePom.expectActionsSectionVisible(axeAvecActionsNom);
    await editAxePom.expectAxeMenuItemIsVisible(
      axeAvecIndicateurs,
      'Lier des indicateurs'
    );
    await editAxePom.expectAxeMenuItemIsVisible(
      axeAvecDescription,
      'Supprimer la description'
    );

    // Désactiver l'option "Description"
    await editPlanPom.togglePlanDisplayOption('Description');
    await editPlanPom.expectPlanDisplayOptionIsUnchecked('Description');
    // Vérifier que la section Description n'est plus visible
    await editAxePom.expectDescriptionSectionNotVisible(
      axeAvecDescription,
      description
    );
    // Vérifier que l'option du menu est désactivée
    await editAxePom.expectAxeMenuItemIsDisabled(
      axeAvecDescription,
      'Supprimer la description'
    );

    // Réactiver l'option "Description"
    await editPlanPom.togglePlanDisplayOption('Description');
    await editPlanPom.expectPlanDisplayOptionIsChecked('Description');
    // Vérifier que la section Description redevient visible
    await editAxePom.expectDescriptionSectionVisible(
      axeAvecDescription,
      description
    );
    await editAxePom.expectAxeMenuItemIsVisible(
      axeAvecDescription,
      'Supprimer la description'
    );

    // Désactiver l'option "Indicateurs"
    await editPlanPom.togglePlanDisplayOption('Indicateurs');
    await editPlanPom.expectPlanDisplayOptionIsUnchecked('Indicateurs');
    // Vérifier que "Graphique des indicateurs" reste cochée mais devient désactivée
    await editPlanPom.expectPlanDisplayOptionIsChecked(
      'Graphique des indicateurs'
    );
    await editPlanPom.expectPlanDisplayOptionIsDisabled(
      'Graphique des indicateurs'
    );
    // Vérifier que la section Indicateurs n'est plus visible
    await editAxePom.expectIndicateursSectionNotVisible(axeAvecIndicateurs);
    // Vérifier que l'option du menu est désactivée
    await editAxePom.expectAxeMenuItemIsDisabled(
      axeAvecIndicateurs,
      'Lier des indicateurs'
    );

    // Réactiver l'option "Indicateurs"
    await editPlanPom.togglePlanDisplayOption('Indicateurs');
    await editPlanPom.expectPlanDisplayOptionIsChecked('Indicateurs');
    // Vérifier que la section Indicateurs redevient visible
    await editAxePom.expectIndicateursSectionVisible(axeAvecIndicateurs);
    await editAxePom.expectAxeMenuItemIsVisible(
      axeAvecIndicateurs,
      'Lier des indicateurs'
    );
    // Vérifier que "Graphique des indicateurs" redevient activable et reste cochée
    await editPlanPom.expectPlanDisplayOptionIsChecked(
      'Graphique des indicateurs'
    );

    // Désactiver "Graphique des indicateurs"
    await editPlanPom.togglePlanDisplayOption('Graphique des indicateurs');
    await editPlanPom.expectPlanDisplayOptionIsUnchecked(
      'Graphique des indicateurs'
    );
    // Vérifier que les indicateurs restent visibles mais sans graphique
    await editAxePom.expectIndicateursSectionVisible(axeAvecIndicateurs);
    await editAxePom.expectIndicateurLinkedToAxe(
      axeAvecIndicateurs,
      indicateurTitre
    );
    await editAxePom.expectIndicateursChartNotVisible(axeAvecIndicateurs);

    // Réactiver l'option
    await editPlanPom.togglePlanDisplayOption('Graphique des indicateurs');
    await editPlanPom.expectPlanDisplayOptionIsChecked(
      'Graphique des indicateurs'
    );
    // Vérifier que les indicateurs sont visibles et avec leur graphique
    await editAxePom.expectIndicateursSectionVisible(axeAvecIndicateurs);
    await editAxePom.expectIndicateurLinkedToAxe(
      axeAvecIndicateurs,
      indicateurTitre
    );
    await editAxePom.expectIndicateursChartVisible(axeAvecIndicateurs);

    // Désactiver l'option "Actions"
    await editPlanPom.togglePlanDisplayOption('Actions');
    await editPlanPom.expectPlanDisplayOptionIsUnchecked('Actions');
    // Vérifier que la section Actions n'est plus visible
    await editAxePom.expectActionsSectionNotVisible(axeAvecActionsNom);

    // Réactiver l'option "Actions"
    await editPlanPom.togglePlanDisplayOption('Actions');
    await editPlanPom.expectPlanDisplayOptionIsChecked('Actions');
    // Vérifier que la section Actions redevient visible
    await editAxePom.expectActionsSectionVisible(axeAvecActionsNom);
  });
});
