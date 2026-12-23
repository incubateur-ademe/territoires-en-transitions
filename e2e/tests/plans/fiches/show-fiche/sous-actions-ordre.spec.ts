import { expect } from '@playwright/test';
import { test as baseTest } from 'tests/main.fixture';
import { SousActionsPom } from './sous-actions.pom';

const test = baseTest.extend<{ sousActionsPom: SousActionsPom }>({
  sousActionsPom: async ({ page }, use) => {
    await use(new SousActionsPom(page));
  },
});

test.describe('Ordre des sous-actions', () => {
  let collectiviteId: number;
  let ficheId: number;

  test.beforeEach(async ({ collectivites, fiches }) => {
    const { collectivite, user } = await collectivites.addCollectiviteAndUser({
      userArgs: { role: 'admin', autoLogin: true },
    });
    collectiviteId = collectivite.data.id;
    [ficheId] = await fiches.create(user, [
      { titre: 'Action parente', collectiviteId },
    ]);
    for (const titre of ['Étape A', 'Étape B', 'Étape C']) {
      await fiches.create(user, [{ titre, collectiviteId, parentId: ficheId }]);
    }
  });

  test('se change en glissant une sous-action, et se garde au rechargement', async ({
    page,
    sousActionsPom,
  }) => {
    await sousActionsPom.goto(collectiviteId, ficheId);
    await expect(sousActionsPom.lignes).toContainText([
      'Étape A',
      'Étape B',
      'Étape C',
    ]);

    await sousActionsPom.glisser('Étape C', 'Étape A');
    await expect(sousActionsPom.lignes).toContainText([
      'Étape C',
      'Étape A',
      'Étape B',
    ]);

    await page.reload();
    await expect(sousActionsPom.lignes).toContainText([
      'Étape C',
      'Étape A',
      'Étape B',
    ]);

    await sousActionsPom.clickAddSousAction();
    await expect(sousActionsPom.lignes).toContainText([
      'Étape C',
      'Étape A',
      'Étape B',
      'Sans titre',
    ]);
  });

  test('se change au clavier', async ({ page, sousActionsPom }) => {
    await sousActionsPom.goto(collectiviteId, ficheId);

    await sousActionsPom.poignee('Étape A').focus();
    await page.keyboard.press('Space');
    await expect(
      page.getByText('Sous-action saisie, position 1 sur 3.')
    ).toBeAttached();
    await page.keyboard.press('ArrowDown');
    await expect(page.getByText('Position 2 sur 3.')).toBeAttached();
    await page.keyboard.press('Space');

    await expect(sousActionsPom.lignes).toContainText([
      'Étape B',
      'Étape A',
      'Étape C',
    ]);
  });

  test('ne se change pas en lecture seule', async ({
    collectivites,
    sousActionsPom,
  }) => {
    const lecteur = await collectivites
      .getCollectivite()
      .addUser({ role: 'lecture' });
    await lecteur.login();

    await sousActionsPom.goto(collectiviteId, ficheId);

    await expect(sousActionsPom.lignes).toContainText([
      'Étape A',
      'Étape B',
      'Étape C',
    ]);
    await expect(sousActionsPom.poignees).toHaveCount(0);
  });
});
