import { expect } from '@playwright/test';
import { test } from 'tests/main.fixture';
import { SousIndicateursValeursPom } from './sous-indicateurs-valeurs.pom';

const PARENT = 'cae_2.a';
const ANNEE = 2022;
const SECTEUR = 'Tertiaire';
const SOUS_SECTEUR = 'Chauffage';
const SOUS_SECTEUR_IDENTIFIANT = 'cae_2.fa';
const NO_COLOR = 'rgba(0, 0, 0, 0)';

test.describe('Tableau d’un indicateur prédéfini avec sous-indicateurs', () => {
  let collectiviteId: number;

  test.beforeEach(async ({ page, collectivites, indicateurs }) => {
    const { collectivite, user } = await collectivites.addCollectiviteAndUser({
      userArgs: { autoLogin: true },
    });
    collectiviteId = collectivite.data.id;
    for (const [identifiantReferentiel, resultat] of [
      [PARENT, 100],
      [SOUS_SECTEUR_IDENTIFIANT, 10],
    ] as const) {
      await indicateurs.addResultats(user, {
        collectiviteId,
        identifiantReferentiel,
        valeurs: [{ dateValeur: `${ANNEE}-01-01`, resultat }],
      });
    }
    await page.goto('/');
  });

  test('Supprimer une colonne montre le résultat de la collectivité dans la confirmation, et « Annuler » ne supprime rien', async ({
    page,
  }) => {
    const pom = new SousIndicateursValeursPom(page);
    await pom.gotoPredefini(collectiviteId, PARENT);

    await page
      .getByRole('button', {
        name: `Supprimer la période ${ANNEE}`,
        exact: true,
      })
      .click();
    const dialog = page.getByRole('dialog', {
      name: 'Confirmer la suppression',
    });
    await expect(
      dialog.getByRole('row').filter({
        has: page.getByRole('cell', { name: /^Résultat/ }),
      })
    ).toContainText('100');

    await dialog.getByRole('button', { name: 'Annuler' }).click();

    await expect(dialog).toHaveCount(0);
    await expect(
      pom.valueButton(pom.collectiviteGroupRow(), ANNEE, 'Résultat')
    ).toContainText('100');
  });

  test('Les lignes dépliées le restent au retour d’un sous-indicateur', async ({
    page,
  }) => {
    const pom = new SousIndicateursValeursPom(page);
    await pom.gotoPredefini(collectiviteId, PARENT);
    await pom.expandCollectiviteGroup();
    await page.getByRole('button', { name: `Déplier ${SECTEUR}` }).click();
    const sousSecteur = page.getByRole('rowheader', { name: SOUS_SECTEUR });
    await expect(sousSecteur).toBeVisible();

    await sousSecteur.hover();
    await page.getByRole('link', { name: `Ouvrir ${SOUS_SECTEUR}` }).click();
    await page.waitForURL((url) => !url.pathname.endsWith(`/${PARENT}`));
    await page.goBack();

    await expect(sousSecteur).toBeVisible();
    await expect(
      page.getByRole('button', { name: `Replier ${SECTEUR}` })
    ).toHaveAttribute('aria-expanded', 'true');
  });

  test('Seul un sous-indicateur direct, dessiné dans le graphique, porte un trait de couleur', async ({
    page,
  }) => {
    const pom = new SousIndicateursValeursPom(page);
    await pom.gotoPredefini(collectiviteId, PARENT);
    await pom.expandCollectiviteGroup();
    await page.getByRole('button', { name: `Déplier ${SECTEUR}` }).click();

    const swatchOf = (label: string) =>
      page.getByRole('rowheader', { name: label }).locator('span.h-1.w-5');
    await expect(swatchOf(SECTEUR)).not.toHaveCSS('background-color', NO_COLOR);
    await expect(swatchOf(SOUS_SECTEUR)).toHaveCSS(
      'background-color',
      NO_COLOR
    );
  });
});
