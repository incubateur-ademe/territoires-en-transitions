import { expect } from '@playwright/test';
import { test } from 'tests/main.fixture';
import { IndicateurValeursPom } from './indicateur-valeurs.pom';

const LIST_DELAY_MS = 4000;
const RELEASE_BUDGET_MS = 2000;
const YEAR = 2021;

test.describe("Saisie d'une valeur dans le tableau d'un indicateur", () => {
  test('La cellule se libère et affiche la valeur enregistrée sans attendre le rechargement des valeurs', async ({
    page,
    collectivites,
    indicateurs,
    indicateurDetailPom,
  }) => {
    const { collectivite, user } = await collectivites.addCollectiviteAndUser({
      userArgs: { autoLogin: true },
    });
    const collectiviteId = collectivite.data.id;
    const indicateurId = await indicateurs.create(user, {
      collectiviteId,
      titre: 'Déchets collectés',
      unite: 'kg',
    });
    await user.getTrpcClient().indicateurs.valeurs.upsert.mutate({
      collectiviteId,
      indicateurId,
      periodicite: 'annuelle',
      dateValeur: `${YEAR}-01-01`,
      resultat: 5,
    });
    await indicateurDetailPom.goto(collectiviteId, indicateurId);
    const valeurs = new IndicateurValeursPom(page);
    await page.route(/indicateurs\.valeurs\.list/, async (route) => {
      await new Promise((resolve) => setTimeout(resolve, LIST_DELAY_MS));
      await route.continue();
    });

    const startedAt = Date.now();
    await valeurs.editValeur(YEAR, 'Résultat', '12');

    expect(Date.now() - startedAt).toBeLessThan(RELEASE_BUDGET_MS);
    await expect(valeurs.valueButton(YEAR, 'Résultat')).toContainText('12');
  });
});
