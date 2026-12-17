import { expect } from '@playwright/test';
import { test } from 'tests/main.fixture';
import type { UserFixture } from 'tests/users/users.fixture';
import {
  registerTotauxScenarios,
  SUM_MISMATCH_WARNING,
  YEAR,
} from './sous-indicateurs-totaux.scenarios';
import { SousIndicateursValeursPom } from './sous-indicateurs-valeurs.pom';

const FUTURE_YEAR = 2040;
const MAX_COMPACT_ROW_HEIGHT = 60;

test.describe("Total d'un indicateur personnalisé avec sous-indicateurs", () => {
  let owner: UserFixture;
  let collectiviteId: number;
  let parentId: number;
  let menagersId: number;
  let verreId: number;

  const upsertValeur = ({
    indicateurId,
    annee = YEAR,
    resultat,
    objectif,
  }: {
    indicateurId: number;
    annee?: number;
    resultat?: number;
    objectif?: number;
  }) =>
    owner.getTrpcClient().indicateurs.valeurs.upsert.mutate({
      collectiviteId,
      indicateurId,
      periodicite: 'annuelle',
      dateValeur: `${annee}-01-01`,
      resultat,
      objectif,
    });

  test.beforeEach(async ({ page, collectivites, indicateurs }) => {
    const { collectivite, user } = await collectivites.addCollectiviteAndUser({
      userArgs: { autoLogin: true },
    });
    owner = user;
    collectiviteId = collectivite.data.id;
    parentId = await indicateurs.create(user, {
      collectiviteId,
      titre: 'Déchets collectés',
      unite: 'kg',
    });
    menagersId = await indicateurs.create(user, {
      collectiviteId,
      titre: 'Ménagers',
      parentId,
    });
    verreId = await indicateurs.create(user, {
      collectiviteId,
      titre: 'Verre',
      parentId,
    });
    await page.goto('/');
  });

  registerTotauxScenarios({
    seed: async ({ parent, firstChild, secondChild }) => {
      for (const [indicateurId, resultat] of [
        [parentId, parent],
        [menagersId, firstChild],
        [verreId, secondChild],
      ] as const) {
        if (resultat !== undefined) {
          await upsertValeur({ indicateurId, resultat });
        }
      }
    },
    goto: async (pom) => {
      await pom.page.goto(
        `/collectivite/${collectiviteId}/indicateurs/perso/${parentId}`
      );
      await expect(pom.totalRow()).toBeVisible();
    },
    totalRowOf: (pom) => pom.totalRow(),
    secondChildRowOf: async (pom) => pom.row('Verre'),
  });

  test('Une ligne de sous-indicateur qui porte des valeurs reste compacte', async ({
    page,
  }) => {
    await upsertValeur({ indicateurId: menagersId, resultat: 5, objectif: 8 });
    const pom = new SousIndicateursValeursPom(page);
    await page.goto(
      `/collectivite/${collectiviteId}/indicateurs/perso/${parentId}`
    );

    const box = await pom.row('Ménagers').boundingBox();

    expect(box?.height).toBeLessThan(MAX_COMPACT_ROW_HEIGHT);
  });

  test('Sans total saisi, la somme des objectifs est affichée quand tous les sous-indicateurs en ont un', async ({
    page,
  }) => {
    await upsertValeur({ indicateurId: menagersId, objectif: 20 });
    await upsertValeur({ indicateurId: verreId, objectif: 30 });
    const pom = new SousIndicateursValeursPom(page);
    await page.goto(
      `/collectivite/${collectiviteId}/indicateurs/perso/${parentId}`
    );

    await expect(
      pom.valueButton(pom.totalRow(), YEAR, 'Objectif')
    ).toContainText('50');
    await expect(
      pom.cell(pom.totalRow(), YEAR).getByText(/Objectif manquant/)
    ).toHaveCount(0);
  });

  test("Un objectif saisi sur le total, différent de la somme d'un détail complet, est conservé avec un avertissement", async ({
    page,
  }) => {
    await upsertValeur({ indicateurId: parentId, objectif: 100 });
    await upsertValeur({ indicateurId: menagersId, objectif: 20 });
    await upsertValeur({ indicateurId: verreId, objectif: 30 });
    const pom = new SousIndicateursValeursPom(page);
    await page.goto(
      `/collectivite/${collectiviteId}/indicateurs/perso/${parentId}`
    );

    const cell = pom.cell(pom.totalRow(), YEAR);
    await expect(
      pom.valueButton(pom.totalRow(), YEAR, 'Objectif')
    ).toContainText('100');
    await expect(cell.getByText(SUM_MISMATCH_WARNING)).toHaveCount(1);
  });

  test("« Appliquer » remet la somme d'un détail complet à la place de l'objectif saisi sur le total", async ({
    page,
  }) => {
    await upsertValeur({ indicateurId: parentId, objectif: 100 });
    await upsertValeur({ indicateurId: menagersId, objectif: 20 });
    await upsertValeur({ indicateurId: verreId, objectif: 30 });
    const pom = new SousIndicateursValeursPom(page);
    await page.goto(
      `/collectivite/${collectiviteId}/indicateurs/perso/${parentId}`
    );
    const cell = pom.cell(pom.totalRow(), YEAR);

    await pom.openField(pom.totalRow(), YEAR, 'Objectif');
    await cell
      .getByRole('button', { name: 'Revenir à la somme du détail (50)' })
      .click();

    await expect(
      pom.valueButton(pom.totalRow(), YEAR, 'Objectif')
    ).toContainText('50');
    await expect(cell.getByText(SUM_MISMATCH_WARNING)).toHaveCount(0);
  });

  test("« Appliquer » sur l'objectif du total retient l'objectif saisi d'un sous-indicateur dont un sous-indicateur est vide", async ({
    page,
    indicateurs,
  }) => {
    const menagersRecyclablesId = await indicateurs.create(owner, {
      collectiviteId,
      titre: 'Recyclables',
      parentId: menagersId,
    });
    await indicateurs.create(owner, {
      collectiviteId,
      titre: 'Résiduels',
      parentId: menagersId,
    });
    await upsertValeur({ indicateurId: parentId, objectif: 100 });
    await upsertValeur({ indicateurId: menagersId, objectif: 20 });
    await upsertValeur({ indicateurId: menagersRecyclablesId, objectif: 20 });
    await upsertValeur({ indicateurId: verreId, objectif: 30 });
    const pom = new SousIndicateursValeursPom(page);
    await page.goto(
      `/collectivite/${collectiviteId}/indicateurs/perso/${parentId}`
    );
    const cell = pom.cell(pom.totalRow(), YEAR);

    await pom.openField(pom.totalRow(), YEAR, 'Objectif');
    await cell
      .getByRole('button', { name: 'Revenir à la somme du détail (50)' })
      .click();

    await expect(
      pom.valueButton(pom.totalRow(), YEAR, 'Objectif')
    ).toContainText('50');
    await expect(cell.getByText(/Objectif manquant/)).toHaveCount(0);
  });

  test("« Appliquer » sur le résultat du total conserve l'objectif saisi dans la même colonne", async ({
    page,
  }) => {
    await upsertValeur({ indicateurId: parentId, resultat: 100, objectif: 70 });
    await upsertValeur({ indicateurId: menagersId, resultat: 60 });
    await upsertValeur({ indicateurId: verreId, resultat: 30 });
    const pom = new SousIndicateursValeursPom(page);
    const url = `/collectivite/${collectiviteId}/indicateurs/perso/${parentId}`;
    await page.goto(url);
    const cell = pom.cell(pom.totalRow(), YEAR);

    await pom.openField(pom.totalRow(), YEAR, 'Résultat');
    await cell
      .getByRole('button', { name: 'Revenir à la somme du détail (90)' })
      .click();
    await expect(
      pom.valueButton(pom.totalRow(), YEAR, 'Résultat')
    ).toContainText('90');
    await page.goto(url);

    await expect(
      pom.valueButton(pom.totalRow(), YEAR, 'Résultat')
    ).toContainText('90');
    await expect(
      pom.valueButton(pom.totalRow(), YEAR, 'Objectif')
    ).toContainText('70');
  });

  test("Une date qui n'a que des objectifs laisse le résultat du total vide, sans le signaler incomplet", async ({
    page,
  }) => {
    await upsertValeur({
      indicateurId: menagersId,
      annee: FUTURE_YEAR,
      objectif: 5,
    });
    const pom = new SousIndicateursValeursPom(page);
    await page.goto(
      `/collectivite/${collectiviteId}/indicateurs/perso/${parentId}`
    );

    const cell = pom.cell(pom.totalRow(), FUTURE_YEAR);
    await expect(cell.getByText('Objectif manquant : Verre')).toHaveCount(1);
    await expect(cell.getByText(/Résultat manquant/)).toHaveCount(0);
  });

  test("Effacer le total saisi d'un détail incomplet fait revenir le signalement des sous-indicateurs manquants", async ({
    page,
  }) => {
    await upsertValeur({ indicateurId: parentId, resultat: 50 });
    await upsertValeur({ indicateurId: menagersId, resultat: 90 });
    const pom = new SousIndicateursValeursPom(page);
    await page.goto(
      `/collectivite/${collectiviteId}/indicateurs/perso/${parentId}`
    );

    await pom.saveValeur({
      row: pom.totalRow(),
      annee: YEAR,
      champ: 'Résultat',
      value: '',
    });

    const cell = pom.cell(pom.totalRow(), YEAR);
    await expect(cell.getByText('Résultat manquant : Verre')).toHaveCount(1);
    await expect(cell.getByText(SUM_MISMATCH_WARNING)).toHaveCount(0);
  });
});
