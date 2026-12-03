import { expect, Page } from '@playwright/test';
import { test } from 'tests/main.fixture';
import { SousIndicateursValeursPom } from './sous-indicateurs-valeurs.pom';

const PARENT = 'cae_2.a';
const SECTEUR_ENFANT = 'Résidentiel';
const SECTEUR_ENFANT_IDENTIFIANT = 'cae_2.e';
const VECTEUR_ENFANT = 'Gaz';
const VECTEUR_ENFANT_IDENTIFIANT = 'cae_2.n';

const chooseSegmentation = async (
  page: Page,
  { from, to }: { from: string; to: string }
) => {
  await page
    .getByRole('button', { name: 'ouvrir le menu' })
    .filter({ hasText: from })
    .click();
  await page.getByText(to, { exact: true }).click();
};

const expandCollectiviteGroup = (page: Page) =>
  page
    .getByRole('button', { name: 'Déplier Données de la collectivité' })
    .click();

test.describe('Segmentation du tableau d’un indicateur prédéfini avec sous-indicateurs', () => {
  let collectiviteId: number;

  test.beforeEach(async ({ page, collectivites, indicateurs }) => {
    const { collectivite, user } = await collectivites.addCollectiviteAndUser({
      userArgs: { autoLogin: true },
    });
    collectiviteId = collectivite.data.id;
    for (const identifiantReferentiel of [
      SECTEUR_ENFANT_IDENTIFIANT,
      VECTEUR_ENFANT_IDENTIFIANT,
    ]) {
      await indicateurs.addResultats(user, {
        collectiviteId,
        identifiantReferentiel,
        valeurs: [{ dateValeur: '2022-01-01', resultat: 10 }],
      });
    }
    await page.goto('/');
  });

  test('Choisir « Par énergie » remplace les secteurs par les vecteurs, et « Par secteurs » les ramène', async ({
    page,
  }) => {
    const pom = new SousIndicateursValeursPom(page);
    await pom.gotoPredefini(collectiviteId, PARENT);
    await expandCollectiviteGroup(page);
    await expect(pom.row(SECTEUR_ENFANT)).toBeVisible();
    await expect(pom.row(VECTEUR_ENFANT)).toHaveCount(0);

    await chooseSegmentation(page, {
      from: 'Par secteurs',
      to: 'Par énergie',
    });
    await expandCollectiviteGroup(page);

    await expect(pom.row(VECTEUR_ENFANT)).toBeVisible();
    await expect(pom.row(SECTEUR_ENFANT)).toHaveCount(0);

    await chooseSegmentation(page, {
      from: 'Par énergie',
      to: 'Par secteurs',
    });
    await expandCollectiviteGroup(page);

    await expect(pom.row(SECTEUR_ENFANT)).toBeVisible();
    await expect(pom.row(VECTEUR_ENFANT)).toHaveCount(0);
  });
});
