import { expect } from '@playwright/test';
import { TagEnum } from '@tet/domain/collectivites';
import { testWithReferentiels as test } from '../referentiels.fixture';

test('Retirer les derniers pilotes depuis le tableau du référentiel', async ({
  page,
  collectivites,
  referentielScoresPom,
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  referentiels, // Nettoyage avant la suppression de la collectivité.
}) => {
  const { collectivite, user } = await collectivites.addCollectiviteAndUser({
    userArgs: { autoLogin: true },
  });
  const collectiviteId = collectivite.data.id;
  const client = user.getTrpcClient();
  const personneNom = `${user.data.prenom} ${user.data.nom}`;
  const service = await client.collectivites.tags.create.mutate({
    collectiviteId,
    tagType: TagEnum.Service,
    nom: 'Service transition',
  });
  for (const mesureId of ['cae_1.1.1', 'cae_1.1.2']) {
    await client.referentiels.actions.upsertPilotes.mutate({
      collectiviteId,
      mesureId,
      pilotes: [{ userId: user.data.id }],
    });
  }
  await client.referentiels.actions.upsertServices.mutate({
    collectiviteId,
    mesureId: 'cae_1.1.1',
    services: [{ serviceTagId: service.id }],
  });
  await user.precomputeReferentielSnapshot(collectiviteId, 'cae');
  await page.goto('/');
  await referentielScoresPom.goto('cae');
  const row = referentielScoresPom.getActionRowLocator('1.1.1');
  await expect(row).toBeVisible();

  await page.getByRole('button', { name: 'Colonnes' }).click();
  await page
    .getByRole('checkbox', { name: 'Personnes pilotes', exact: true })
    .check();
  await page
    .getByRole('checkbox', {
      name: 'Directions ou services pilotes',
      exact: true,
    })
    .check();
  await page.keyboard.press('Escape');

  // Une suppression lente bloque seulement cette mesure, même si son
  // sélecteur est fermé puis rouvert avant le rafraîchissement des données.
  let releaseDeletion: () => void = () => undefined;
  const deletionGate = new Promise<void>((resolve) => {
    releaseDeletion = resolve;
  });
  let notifyDeletionStarted: () => void = () => undefined;
  const deletionStarted = new Promise<void>((resolve) => {
    notifyDeletionStarted = resolve;
  });
  let releaseRefresh: () => void = () => undefined;
  const refreshGate = new Promise<void>((resolve) => {
    releaseRefresh = resolve;
  });
  let notifyRefreshStarted: () => void = () => undefined;
  const refreshStarted = new Promise<void>((resolve) => {
    notifyRefreshStarted = resolve;
  });
  const refreshRoute = '**/*referentiels.actions.listActionsGroupedById*';
  const deleteRoute = '**/*referentiels.actions.deletePilotes*';
  await page.route(deleteRoute, async (route) => {
    if (route.request().postData()?.includes('cae_1.1.1')) {
      notifyDeletionStarted();
      await deletionGate;
    }
    await route.continue();
  });

  await row.getByRole('cell', { name: personneNom, exact: true }).click();
  await page.getByRole('button', { name: personneNom }).click();
  await deletionStarted;
  const deletePilotes = page.waitForResponse(
    (response) =>
      response.url().includes('referentiels.actions.deletePilotes') &&
      response.request().postData()?.includes('cae_1.1.1') === true &&
      response.ok()
  );
  const option = page
    .getByTestId('personnes-options')
    .getByRole('button', { name: personneNom });
  try {
    await expect(option).toHaveCount(0);
    await page.keyboard.press('Escape');
    await row.getByRole('cell', { name: personneNom, exact: true }).click();
    await expect(option).toHaveCount(0);
    await page.keyboard.press('Escape');

    const otherRow = referentielScoresPom.getActionRowLocator('1.1.2');
    await otherRow
      .getByRole('cell', { name: personneNom, exact: true })
      .click();
    await expect(option).toBeVisible();
    const otherPilotesDeleted = page.waitForResponse(
      (response) =>
        response.url().includes('referentiels.actions.deletePilotes') &&
        response.request().postData()?.includes('cae_1.1.2') === true &&
        response.ok()
    );
    await option.click();
    await otherPilotesDeleted;
    await page.keyboard.press('Escape');
    await expect(
      otherRow.getByText('Ajouter une personne pilote', { exact: true })
    ).toBeVisible();

    // La suppression réussit, mais ses nouvelles données ne sont pas encore
    // disponibles : la sélection doit rester bloquée jusqu'au rafraîchissement.
    await page.route(refreshRoute, async (route) => {
      notifyRefreshStarted();
      await refreshGate;
      await route.continue();
    });
    releaseDeletion();
    await deletePilotes;
    await refreshStarted;
    await row.getByRole('cell', { name: personneNom, exact: true }).click();
    await expect(option).toHaveCount(0);
    await page.keyboard.press('Escape');

    releaseRefresh();
    const emptyPersonne = row.getByText('Ajouter une personne pilote', {
      exact: true,
    });
    await expect(emptyPersonne).toBeVisible();
    await emptyPersonne.click();
    await expect(option).toBeVisible();
    await page.keyboard.press('Escape');
  } finally {
    releaseDeletion();
    releaseRefresh();
    await deletePilotes;
    await page.unroute(deleteRoute);
    await page.unroute(refreshRoute);
  }

  await row.getByRole('cell', { name: service.nom, exact: true }).click();
  const deleteServices = page.waitForResponse(
    (response) =>
      response.url().includes('referentiels.actions.deleteServices') &&
      response.ok()
  );
  await page.getByRole('button', { name: service.nom }).click();
  await deleteServices;
  await page.keyboard.press('Escape');

  await page.reload();
  await expect(
    row.getByText('Ajouter une personne pilote', { exact: true })
  ).toBeVisible();
  await expect(
    row.getByText('Ajouter une direction ou service pilote', { exact: true })
  ).toBeVisible();
});
