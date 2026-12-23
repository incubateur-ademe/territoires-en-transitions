import { expect } from '@playwright/test';
import { authUsersTable } from '@tet/backend/users/models/auth-users.table';
import { eq } from 'drizzle-orm';
import { testWithCollectivites } from 'tests/collectivite/collectivites.fixture';
import { databaseService } from 'tests/shared/database.service';
import { SigninUserPom } from './signin-user.pom';

const EXISTING_USER_EMAIL = 'YoLO@dodo.com';
const INVALID_PASSWORD = "n'importe quoi";

const finaliserMonInscriptionUrl = /\/finaliser-mon-inscription$/;

const test = testWithCollectivites;

test('affiche les deux modes de connexion sans débordement sur mobile', async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 844 });
  await page.goto('/login', { waitUntil: 'domcontentloaded' });
  const dialog = page.getByTestId('SignInPage');
  const password = dialog.getByRole('tab', { name: /mot de passe/ });
  const link = dialog.getByRole('tab', { name: /lien de connexion/ });
  await expect(password).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
  await expect(dialog).toBeInViewport({ ratio: 1 });
  await expect(password).toBeInViewport({ ratio: 1 });
  await expect(link).toBeInViewport({ ratio: 1 });
  await link.click();
  await expect(link).toHaveAttribute('aria-selected', 'true');
  await expect(dialog.getByLabel('Email de connexion')).toBeInViewport({
    ratio: 1,
  });
});

test.describe('Login avec mot de passe', () => {
  let pom: SigninUserPom;

  test.beforeEach(async ({ page }) => {
    pom = new SigninUserPom(page);
    await pom.goToAuthUrl();
  });

  test('affiche le tableau de bord personnel après connexion', async ({
    page,
    collectivites,
  }) => {
    const { collectivite, user } = await collectivites.addCollectiviteAndUser();
    await pom.fillAndSubmitLoginForm(user.data.email, user.data.password);
    await expect(page).toHaveURL(
      `/collectivite/${collectivite.data.id}/tableau-de-bord/personnel`
    );
    await expect(
      page.getByRole('heading', {
        level: 1,
        name: `Bonjour ${user.data.prenom}`,
        exact: true,
      })
    ).toBeVisible();
  });

  test("en tant qu'utilisateur non encore rattaché", async ({
    page,
    users,
  }) => {
    pom = new SigninUserPom(page);
    const user = await users.addUser();
    await pom.fillAndSubmitLoginForm(user.data.email, user.data.password);

    await expect(
      page.getByRole('heading', { name: 'Merci pour votre inscription !' })
    ).toBeVisible();
    await expect(page).toHaveURL(finaliserMonInscriptionUrl);

    await expect(
      page.getByText('Bienvenue sur Territoires en Transitions')
    ).toBeHidden();
    await expect(page.locator('[data-test="SignInPage"]')).toBeHidden();
  });

  test('Echouer à se connecter', async ({ page, collectivites }) => {
    const { user } = await collectivites.addCollectiviteAndUser();
    await pom.fillAndSubmitLoginForm(user.data.email, INVALID_PASSWORD);

    await expect(page.locator('[data-test="SignInPage"]')).toBeVisible();
    await expect(page.locator('[data-test="auth.login.error"]')).toContainText(
      "L'email ou le mot de passe ne correspondent pas"
    );
  });

  test(
    'réinitialiser son mot de passe',
    { tag: '@serial' },
    async ({ page }) => {
      await expect(
        page.locator('[data-test="auth.forgotten-password.form"]')
      ).toBeHidden();

      await page.locator('[data-test="auth.login.forgotten-pwd"]').click();

      await expect(
        page.locator('[data-test="auth.forgotten-password.form"]')
      ).toBeVisible();

      await page
        .locator('[data-test="auth.forgotten-password.form"] input[name=email]')
        .fill(EXISTING_USER_EMAIL);
      await page
        .locator(
          '[data-test="auth.forgotten-password.form"] button[type=submit]'
        )
        .click();

      await expect(
        page.locator('[data-test="auth.login.msg-init-mdp"]')
      ).toBeVisible();
      await expect(
        page.locator('[data-test="auth.forgotten-password.form"]')
      ).toBeHidden();
    }
  );

  test(
    'réinitialiser son mot de passe avec une erreur',
    { tag: '@serial' },
    async ({ page }) => {
      await page.locator('[data-test="auth.login.forgotten-pwd"]').click();

      await page
        .locator('[data-test="auth.forgotten-password.form"] input[name=email]')
        .fill(EXISTING_USER_EMAIL);

      await page.route('**/auth/v*/recover*', (route) => {
        route.fulfill({ status: 400, body: '{}' });
      });

      await page
        .locator(
          '[data-test="auth.forgotten-password.form"] button[type=submit]'
        )
        .click();

      await expect(
        page.locator('[data-test="auth.login.msg-init-mdp"]')
      ).toBeHidden();
      await expect(
        page.locator('[data-test="auth.forgotten-password.form"]')
      ).toBeVisible();
      await expect(
        page.locator('[data-test="auth.forgotten-password.form"]')
      ).toContainText("L'envoi du lien de réinitialisation a échoué");
    }
  );
});

test.describe('Redirection après connexion', () => {
  test('revient à la connexion avec le deep-link si le backend refuse une session vérifiée par Supabase', async ({
    page,
    request,
    users,
  }) => {
    const user = await users.addUser();
    // Supabase reconnaît toujours cet utilisateur, mais le backend refuse
    // son rôle anonyme. Cela produit le 401 après la vérification de session,
    // sans dépendre du délai d'expiration d'un JWT.
    await databaseService.db
      .update(authUsersTable)
      .set({ role: 'anon' })
      .where(eq(authUsersTable.id, user.data.id));
    const { accessToken, cookie } = await user.supabaseClient.authenticateUser(
      user.data.email,
      user.data.password
    );
    const authResponse = await request.get(
      `${user.supabaseClient.getSupabaseUrl()}/auth/v1/user`,
      {
        headers: {
          apikey: user.supabaseClient.getSupabaseAnonKey(),
          Authorization: `Bearer ${accessToken}`,
        },
      }
    );
    expect(authResponse.ok()).toBe(true);
    expect(await authResponse.json()).toMatchObject({ id: user.data.id });
    await user.supabaseClient.addAuthCookie(page.context(), cookie);
    const deepLink = '/profil?from=session-expiree';

    await page.goto(deepLink, { waitUntil: 'domcontentloaded' });

    await expect(page).toHaveURL(
      `/login?redirect_to=${encodeURIComponent(deepLink)}`
    );
    await expect(page.getByTestId('SignInPage')).toBeVisible();
  });

  test('renvoie vers la page protégée demandée (deep-link) après connexion', async ({
    page,
    collectivites,
  }) => {
    const { collectivite, user } = await collectivites.addCollectiviteAndUser();
    const deepLink = `/collectivite/${collectivite.data.id}/users`;

    // Accès direct, non authentifié, à une page profonde de l'app : le
    // middleware doit renvoyer vers /login en conservant cette destination.
    await page.goto(deepLink, { waitUntil: 'domcontentloaded' });

    await expect(page).toHaveURL(
      `/login?redirect_to=${encodeURIComponent(deepLink)}`
    );

    const pom = new SigninUserPom(page);
    await pom.fillAndSubmitLoginForm(user.data.email, user.data.password);

    // Une fois connecté, l'utilisateur atterrit sur la page initialement
    // demandée plutôt que sur l'accueil.
    await expect(page).toHaveURL(deepLink);
  });
});

test.describe('Login sans mot de passe', () => {
  let pom: SigninUserPom;

  test.beforeEach(async ({ page }) => {
    pom = new SigninUserPom(page);
    await pom.goToAuthUrl({ tab: 'sans-mdp' });
  });

  test(
    "en tant qu'utilisateur déjà rattaché",
    { tag: '@serial' },
    async ({ page }) => {
      await pom.fillAndSubmitLoginForm(EXISTING_USER_EMAIL);

      await expect(
        page.locator('[data-test="auth.login.msg-lien-envoye"]')
      ).toBeVisible();
    }
  );

  test("en tant qu'utilisateur non encore rattaché", async ({
    page,
    collectivites,
  }) => {
    const { user } = await collectivites.addCollectiviteAndUser();
    await pom.fillAndSubmitLoginForm(user.data.email);

    await expect(
      page.locator('[data-test="auth.login.msg-lien-envoye"]')
    ).toBeVisible();
  });
});
