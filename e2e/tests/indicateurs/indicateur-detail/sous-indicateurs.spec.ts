import { expect } from '@playwright/test';
import { test } from 'tests/main.fixture';
import type { UserFixture } from 'tests/users/users.fixture';
import { IndicateurValeursPom } from './indicateur-valeurs.pom';

const PARENT_TITRE = 'Déchets collectés';

test.describe("Sous-indicateurs d'un indicateur personnalisé", () => {
  let owner: UserFixture;
  let collectiviteId: number;
  let parentId: number;
  let enfantIds: number[];

  test.beforeEach(async ({ page, collectivites, indicateurs }) => {
    const { collectivite, user } = await collectivites.addCollectiviteAndUser({
      userArgs: { autoLogin: true },
    });
    owner = user;
    collectiviteId = collectivite.data.id;
    parentId = await indicateurs.create(user, {
      collectiviteId,
      titre: PARENT_TITRE,
      unite: 'kg',
    });
    enfantIds = [];
    for (const titre of ['Ménagers', 'Verre']) {
      enfantIds.push(
        await indicateurs.create(user, { collectiviteId, titre, parentId })
      );
    }
    await page.goto('/');
  });

  test("L'unité d'un sous-indicateur est désactivée et s'appuie sur celle de son parent", async ({
    page,
    indicateurDetailPom,
  }) => {
    await indicateurDetailPom.goto(collectiviteId, enfantIds[0]);

    const unite = page.getByRole('textbox', { name: /^Unité/ });
    await expect(unite).toBeDisabled();
    await expect(
      page.getByText(
        `Ce sous-indicateur s'appuie sur l'unité de son indicateur parent, ${PARENT_TITRE}`
      )
    ).toBeVisible();
  });

  test("L'unité du parent reste modifiable, sans explication", async ({
    page,
    indicateurDetailPom,
  }) => {
    await indicateurDetailPom.goto(collectiviteId, parentId);

    await expect(page.getByRole('textbox', { name: /^Unité/ })).toBeEnabled();
    await expect(page.getByText(/s'appuie sur l'unité/)).toHaveCount(0);
  });

  test('La suppression du parent propose de conserver ses sous-indicateurs, ce qui est le choix par défaut, et les conserve', async ({
    page,
    indicateurDetailPom,
  }) => {
    await indicateurDetailPom.goto(collectiviteId, parentId);

    await page.locator('[data-test="indicateurs.detail.menu"]').click();
    await page.getByRole('button', { name: "Supprimer l'indicateur" }).click();

    await expect(
      page.getByText('Vous êtes sur le point de supprimer cet indicateur.')
    ).toBeVisible();
    await expect(
      page.getByText('Cet indicateur a 2 sous-indicateurs directs.')
    ).toBeVisible();
    await expect(
      page.getByRole('radio', {
        name: 'Les conserver comme indicateurs indépendants, avec leurs données',
      })
    ).toBeChecked();

    await page.getByRole('button', { name: 'Supprimer', exact: true }).click();

    await indicateurDetailPom.goto(collectiviteId, enfantIds[0]);
    await expect(page.getByRole('textbox', { name: /^Unité/ })).toBeEnabled();
    await expect(page.getByText(/s'appuie sur l'unité/)).toHaveCount(0);
  });

  test("La suppression d'un indicateur sans sous-indicateur garde la description habituelle", async ({
    page,
    indicateurDetailPom,
  }) => {
    await indicateurDetailPom.goto(collectiviteId, enfantIds[0]);

    await page.locator('[data-test="indicateurs.detail.menu"]').click();
    await page.getByRole('button', { name: "Supprimer l'indicateur" }).click();

    await expect(
      page.getByText(/Êtes-vous sûr de vouloir supprimer cet indicateur/)
    ).toBeVisible();
    await expect(
      page.getByText('Vous êtes sur le point de supprimer cet indicateur.')
    ).toHaveCount(0);
  });

  test('Créer un sous-indicateur ouvre son nom, le renommer puis le dissocier', async ({
    page,
    indicateurDetailPom,
  }) => {
    await indicateurDetailPom.goto(collectiviteId, parentId);

    await page
      .getByRole('button', { name: 'Créer un sous-indicateur' })
      .first()
      .click();

    const nom = page.getByRole('textbox', { name: 'Nom du sous-indicateur' });
    await expect(nom).toBeFocused();
    await expect(nom).toHaveValue('Sous-indicateur 3');
    await nom.fill('Papier');
    await nom.press('Enter');

    const renameButton = page.getByRole('button', {
      name: 'Renommer Papier',
    });
    await expect(renameButton).toBeVisible();

    await renameButton.hover();
    await page.getByRole('button', { name: 'Dissocier Papier' }).click();
    await page.getByRole('button', { name: 'Confirmer' }).click();

    await expect(
      page.getByRole('button', { name: 'Renommer Papier' })
    ).toHaveCount(0);
    await expect(
      page.getByRole('button', { name: 'Renommer Ménagers' })
    ).toBeVisible();
  });

  test('Dissocier le dernier sous-indicateur rend au parent le tableau de ses propres valeurs', async ({
    page,
    indicateurDetailPom,
  }) => {
    await owner.getTrpcClient().indicateurs.valeurs.upsert.mutate({
      collectiviteId,
      indicateurId: parentId,
      periodicite: 'annuelle',
      dateValeur: '2022-01-01',
      resultat: 7,
    });
    await indicateurDetailPom.goto(collectiviteId, parentId);

    for (const titre of ['Ménagers', 'Verre']) {
      const renameButton = page.getByRole('button', {
        name: `Renommer ${titre}`,
      });
      await renameButton.hover();
      await page.getByRole('button', { name: `Dissocier ${titre}` }).click();
      await page.getByRole('button', { name: 'Confirmer' }).click();
      await expect(renameButton).toHaveCount(0);
    }

    await expect(
      page.getByRole('table', { name: 'Valeurs des sous-indicateurs' })
    ).toHaveCount(0);
    await expect(
      new IndicateurValeursPom(page).valueButton(2022, 'Résultat')
    ).toContainText('7');
  });

  test('Renommer un sous-indicateur puis appuyer sur Échap garde son nom, et un nom vide n’est pas enregistré', async ({
    page,
    indicateurDetailPom,
  }) => {
    await indicateurDetailPom.goto(collectiviteId, parentId);
    const renameButton = page.getByRole('button', {
      name: 'Renommer Ménagers',
    });
    const nom = page.getByRole('textbox', { name: 'Nom du sous-indicateur' });

    await renameButton.click();
    await nom.fill('Papier');
    await nom.press('Escape');
    await expect(renameButton).toBeFocused();

    await renameButton.click();
    await nom.fill('   ');
    await nom.press('Enter');
    await expect(renameButton).toBeVisible();

    await page.reload();
    await expect(renameButton).toBeVisible();
    await expect(
      page.getByRole('button', { name: 'Renommer Papier' })
    ).toHaveCount(0);
  });

  test('Supprimer un sous-indicateur depuis sa ligne le retire du tableau après confirmation', async ({
    page,
    indicateurDetailPom,
  }) => {
    await indicateurDetailPom.goto(collectiviteId, parentId);

    await page
      .getByRole('button', { name: 'Créer un sous-indicateur' })
      .first()
      .click();
    const nom = page.getByRole('textbox', { name: 'Nom du sous-indicateur' });
    await nom.fill('Papier');
    await nom.press('Enter');

    const renameButton = page.getByRole('button', {
      name: 'Renommer Papier',
    });
    await expect(renameButton).toBeVisible();

    await renameButton.hover();
    await page.getByRole('button', { name: 'Supprimer Papier' }).click();
    await page.getByRole('button', { name: 'Supprimer', exact: true }).click();

    await expect(renameButton).toHaveCount(0);
    await expect(
      page.getByRole('button', { name: 'Renommer Ménagers' })
    ).toBeVisible();
  });

  test('Supprimer une période efface les valeurs de tous les sous-indicateurs en un seul appel', async ({
    page,
    indicateurDetailPom,
  }) => {
    for (const indicateurId of enfantIds) {
      for (const dateValeur of ['2022-01-01', '2023-01-01']) {
        await owner.getTrpcClient().indicateurs.valeurs.upsert.mutate({
          collectiviteId,
          indicateurId,
          periodicite: 'annuelle',
          dateValeur,
          resultat: 5,
        });
      }
    }
    const requestUrls: string[] = [];
    page.on('request', (request) => requestUrls.push(request.url()));
    await indicateurDetailPom.goto(collectiviteId, parentId);

    await page
      .getByRole('button', { name: 'Supprimer la période 2022', exact: true })
      .click();
    await page.getByRole('button', { name: 'Confirmer' }).click();

    await expect(page.getByRole('columnheader', { name: /2022/ })).toHaveCount(
      0
    );
    await expect(
      page.getByRole('columnheader', { name: /2023/ })
    ).toBeVisible();
    await page.reload();
    await expect(
      page.getByRole('columnheader', { name: /2023/ })
    ).toBeVisible();
    await expect(page.getByRole('columnheader', { name: /2022/ })).toHaveCount(
      0
    );
    expect(
      requestUrls.filter((url) =>
        url.includes('indicateurs.valeurs.deletePeriode')
      )
    ).toHaveLength(1);
    expect(
      requestUrls.filter((url) =>
        /indicateurs\.valeurs\.delete(?![A-Za-z])/.test(url)
      )
    ).toHaveLength(0);
  });

  test("Cliquer plusieurs fois de suite sur créer ne crée qu'un seul sous-indicateur", async ({
    page,
    indicateurDetailPom,
  }) => {
    const createRequestUrls: string[] = [];
    page.on('request', (request) => {
      if (request.url().includes('indicateurs.indicateurs.create')) {
        createRequestUrls.push(request.url());
      }
    });
    await indicateurDetailPom.goto(collectiviteId, parentId);
    let releaseCreate = () => {};
    const createGate = new Promise<void>((resolve) => {
      releaseCreate = resolve;
    });
    await page.route(/indicateurs\.indicateurs\.create/, async (route) => {
      await createGate;
      await route.continue();
    });

    const create = page
      .getByRole('button', { name: 'Créer un sous-indicateur' })
      .first();
    await create.click();
    await create.click();
    await create.click();
    expect(createRequestUrls).toHaveLength(1);

    releaseCreate();
    await expect(
      page.getByRole('textbox', { name: 'Nom du sous-indicateur' })
    ).toBeFocused();
    expect(createRequestUrls).toHaveLength(1);
  });

  test("Les lignes dépliées le restent au retour d'un sous-indicateur", async ({
    page,
    indicateurs,
    indicateurDetailPom,
  }) => {
    const recyclablesId = await indicateurs.create(owner, {
      collectiviteId,
      titre: 'Recyclables',
      parentId: enfantIds[0],
    });
    await indicateurDetailPom.goto(collectiviteId, parentId);

    await page.getByRole('button', { name: 'Déplier Ménagers' }).click();
    const recyclables = page.getByRole('rowheader', {
      name: /Recyclables niveau 2/,
    });
    await expect(recyclables).toBeVisible();

    await recyclables.hover();
    await page.getByRole('link', { name: 'Ouvrir Recyclables' }).click();
    await expect(page).toHaveURL(
      new RegExp(`/indicateurs/perso/${recyclablesId}$`)
    );
    await page.goBack();

    await expect(recyclables).toBeVisible();
    await expect(
      page.getByRole('button', { name: 'Replier Ménagers' })
    ).toHaveAttribute('aria-expanded', 'true');
  });
});
