import { expect, Locator, Page } from '@playwright/test';
import { test } from 'tests/main.fixture';
import { SousIndicateursValeursPom } from './sous-indicateurs-valeurs.pom';

export const YEAR = 2022;
export const SUM_MISMATCH_WARNING =
  'La somme des sous-indicateurs contredit ce total';

type TotauxSeed = {
  parent?: number;
  firstChild?: number;
  secondChild?: number;
};

export const registerTotauxScenarios = ({
  seed,
  goto,
  totalRowOf,
  secondChildRowOf,
}: {
  seed: (valeurs: TotauxSeed) => Promise<void>;
  goto: (pom: SousIndicateursValeursPom) => Promise<void>;
  totalRowOf: (pom: SousIndicateursValeursPom) => Locator;
  secondChildRowOf: (pom: SousIndicateursValeursPom) => Promise<Locator>;
}) => {
  const open = async (page: Page) => {
    const pom = new SousIndicateursValeursPom(page);
    await goto(pom);
    const row = totalRowOf(pom);
    return { pom, row, cell: pom.cell(row, YEAR) };
  };

  test('Sans total saisi, un sous-indicateur sans résultat fait signaler le total comme incomplet, sans avertissement', async ({
    page,
  }) => {
    await seed({ firstChild: 60 });
    const { cell } = await open(page);

    await expect(cell.getByText(/Résultat manquant :/)).toHaveCount(1);
    await expect(cell.getByText(SUM_MISMATCH_WARNING)).toHaveCount(0);
  });

  test('Sans total saisi, la somme est affichée quand tous les sous-indicateurs ont un résultat', async ({
    page,
  }) => {
    await seed({ firstChild: 60, secondChild: 30 });
    const { pom, row, cell } = await open(page);

    await expect(pom.valueButton(row, YEAR, 'Résultat')).toContainText('90');
    await expect(cell.getByText(/manquant/)).toHaveCount(0);
    await expect(cell.getByText(SUM_MISMATCH_WARNING)).toHaveCount(0);
  });

  test("Un total saisi garde sa valeur sans avertissement tant qu'un sous-indicateur est manquant, même inférieur à la somme déjà saisie", async ({
    page,
  }) => {
    await seed({ parent: 50, firstChild: 90 });
    const { pom, row, cell } = await open(page);

    await expect(pom.valueButton(row, YEAR, 'Résultat')).toContainText('50');
    await expect(cell.getByText(SUM_MISMATCH_WARNING)).toHaveCount(0);
  });

  test("Un total saisi égal à la somme d'un détail complet ne déclenche aucun avertissement", async ({
    page,
  }) => {
    await seed({ parent: 90, firstChild: 60, secondChild: 30 });
    const { pom, row, cell } = await open(page);

    await expect(pom.valueButton(row, YEAR, 'Résultat')).toContainText('90');
    await expect(cell.getByText(SUM_MISMATCH_WARNING)).toHaveCount(0);
  });

  test("Un total saisi différent de la somme d'un détail complet est conservé avec un avertissement", async ({
    page,
  }) => {
    await seed({ parent: 100, firstChild: 60, secondChild: 30 });
    const { pom, row, cell } = await open(page);

    await expect(pom.valueButton(row, YEAR, 'Résultat')).toContainText('100');
    await expect(cell.getByText(SUM_MISMATCH_WARNING)).toHaveCount(1);
  });

  test("« Appliquer » remet la somme d'un détail complet à la place du total saisi", async ({
    page,
  }) => {
    await seed({ parent: 100, firstChild: 60, secondChild: 30 });
    const { pom, row, cell } = await open(page);

    await pom.openField(row, YEAR, 'Résultat');
    await expect(cell.getByText('Somme : 90')).toBeVisible();
    await cell
      .getByRole('button', { name: 'Revenir à la somme du détail (90)' })
      .click();

    await expect(pom.valueButton(row, YEAR, 'Résultat')).toContainText('90');
    await expect(cell.getByText(SUM_MISMATCH_WARNING)).toHaveCount(0);
  });

  test('Effacer le résultat d’un sous-indicateur fait repasser le total en incomplet', async ({
    page,
  }) => {
    await seed({ firstChild: 60, secondChild: 30 });
    const { pom, row, cell } = await open(page);
    await expect(pom.valueButton(row, YEAR, 'Résultat')).toContainText('90');

    await pom.saveValeur({
      row: await secondChildRowOf(pom),
      annee: YEAR,
      champ: 'Résultat',
      value: '',
    });

    await expect(cell.getByText(/Résultat manquant :/)).toHaveCount(1);
    await expect(pom.valueButton(row, YEAR, 'Résultat')).not.toContainText(
      '90'
    );
  });

  test('Un sous-indicateur à 0 compte comme renseigné dans le total', async ({
    page,
  }) => {
    await seed({ firstChild: 60, secondChild: 0 });
    const { pom, row, cell } = await open(page);

    await expect(pom.valueButton(row, YEAR, 'Résultat')).toContainText('60');
    await expect(cell.getByText(/manquant/)).toHaveCount(0);
  });

  test("« Appliquer » n'est pas proposé quand un sous-indicateur est manquant", async ({
    page,
  }) => {
    await seed({ parent: 50, firstChild: 90 });
    const { pom, row, cell } = await open(page);

    await pom.openField(row, YEAR, 'Résultat');

    await expect(
      cell.getByRole('button', { name: /Revenir à la somme/ })
    ).toHaveCount(0);
    await expect(cell.getByText(/^Somme :/)).toHaveCount(0);
  });
};
