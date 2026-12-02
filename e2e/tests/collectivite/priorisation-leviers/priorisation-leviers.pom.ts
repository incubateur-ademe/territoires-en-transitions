import { expect, Locator, Page } from '@playwright/test';
import { Pertinence } from '@tet/domain/collectivites';
import { CategorieAction, Levier, LevierId } from '@tet/domain/shared';

type PertinenceToggleLabel = 'Levier non pertinent' | 'Levier pertinent';

type CategorieLabel =
  | 'Aménagement & infrastructures'
  | 'Réglementation & planification'
  | 'Financement & fiscalité'
  | 'Gouvernance & partenariats'
  | 'Exemplarité interne'
  | 'Sensibilisation & accompagnement';

type PertinenceTrafficEvent = 'upsert-response' | 'list-request';

export type TourButtonName =
  | 'Suivant'
  | 'Précédent'
  | 'Terminer'
  | 'Passer la visite'
  | 'Commencer la visite'
  | 'Quitter la visite'
  | 'Ouvrir ce levier';

const UPSERT_URL_PATTERN = /collectivites\.pertinenceLeviers\.upsert/;

const TRAJECTOIRE_LEVIERS_URL_PATTERN =
  /\/trpc\/indicateurs\.trajectoires\.leviers\.getData/;

export class PriorisationLeviersPom {
  readonly title: Locator;
  readonly levierButtons: Locator;
  readonly missingMobilisationMessage: Locator;
  readonly pertinenceToggles: Locator;
  readonly saveErrorToast: Locator;

  constructor(readonly page: Page) {
    this.title = page.getByRole('heading', {
      level: 1,
      name: 'Aide à la priorisation',
    });
    const leviersInMatrix = page
      .getByRole('figure')
      .getByRole('listitem')
      .getByRole('button');
    const leviersOutsideMatrix = page
      .getByRole('region', { name: /leviers? hors matrice/ })
      .getByRole('listitem')
      .getByRole('button');
    this.levierButtons = leviersInMatrix.or(leviersOutsideMatrix);
    this.missingMobilisationMessage = page.getByText(
      'Ajoutez des actions pour accéder à cette vue'
    );
    this.pertinenceToggles = page.getByRole('group', {
      name: /^Pertinence du levier /,
    });
    this.saveErrorToast = page.getByText("Erreur lors de l'enregistrement");
  }

  private async stubTrajectoireLeviers(
    leviers: { nom: Levier; objectifReduction: number }[]
  ): Promise<void> {
    await this.page.route(
      /\/trpc\/indicateurs\.trajectoires\.snbc3\.checkStatus/,
      (route) =>
        route.fulfill({
          contentType: 'application/json',
          body: JSON.stringify({
            result: {
              data: { status: 'disponible', leviersDisponibles: true },
            },
          }),
        })
    );
    await this.page.route(TRAJECTOIRE_LEVIERS_URL_PATTERN, (route) =>
      route.fulfill({
        contentType: 'application/json',
        body: JSON.stringify({ result: { data: { secteurs: [{ leviers }] } } }),
      })
    );
  }

  levierPanel(nom: Levier): Locator {
    return this.page.getByRole('complementary', { name: nom, exact: true });
  }

  metricCount(label: RegExp): Locator {
    return this.page
      .getByText(label)
      .locator('xpath=preceding-sibling::span[1]');
  }

  get trajectoireNonDisponibleMessage(): Locator {
    return this.page.getByText(
      "La trajectoire SNBC n'est pas disponible pour votre collectivité"
    );
  }

  get reservedToEpciMessage(): Locator {
    return this.page.getByText('Cette vue est réservée aux EPCI');
  }

  get computeTrajectoireLink(): Locator {
    return this.page.getByRole('link', {
      name: 'Calculer ma trajectoire SNBC',
    });
  }

  get matrixTab(): Locator {
    return this.page.getByRole('tab', {
      name: 'Matrice de priorisation',
      exact: true,
    });
  }

  get breakdownTab(): Locator {
    return this.page.getByRole('tab', { name: 'Carte', exact: true });
  }

  get sousLeviersTab(): Locator {
    return this.page.getByRole('tab', { name: 'Classement', exact: true });
  }

  get sousLeviersCaption(): Locator {
    return this.page.getByText(
      /^Un sous-levier \(levier × catégorie\) par barre/
    );
  }

  get chartDataToggle(): Locator {
    return this.page.getByText('Voir les données du graphique');
  }

  get chartDataTable(): Locator {
    return this.page.getByRole('figure').getByRole('table');
  }

  actionsTrouveesCount(nom: Levier): Locator {
    return this.levierPanel(nom)
      .getByRole('status')
      .filter({ hasText: /actions? de référence trouvées?$/ });
  }

  categorieHeading(nom: Levier, categorie: CategorieLabel): Locator {
    return this.levierPanel(nom).getByRole('heading', {
      level: 3,
      name: categorie,
      exact: true,
    });
  }

  actionCardInPanel(nom: Levier, titre: string): Locator {
    return this.levierPanel(nom)
      .getByRole('listitem')
      .filter({
        has: this.page.getByRole('heading', { level: 2, name: titre }),
      });
  }

  async chooseCategoriesInPanel(
    nom: Levier,
    categories: readonly CategorieLabel[]
  ): Promise<void> {
    await this.levierPanel(nom)
      .getByRole('group', { name: 'Toutes les catégories' })
      .getByRole('button', { name: 'ouvrir le menu' })
      .click();
    await categories.reduce(
      (previousClicks, categorie) =>
        previousClicks.then(() =>
          this.page
            .getByRole('button', { name: categorie, exact: true })
            .click()
        ),
      Promise.resolve()
    );
  }

  noActionMessage(nom: Levier): Locator {
    return this.levierPanel(nom).getByText(
      "Nous n'avons pas de recommandation sur ce levier."
    );
  }

  ignoredActionsAccordion(nom: Levier): Locator {
    return this.levierPanel(nom).getByRole('button', {
      name: /actions? marquées? « Pas intéressé »/,
    });
  }

  get preselectionLink(): Locator {
    return this.page.getByRole('link', {
      name: /Voir (mes actions|mon action) sauvegardées?$/,
    });
  }

  get preselectionTitle(): Locator {
    return this.page.getByRole('heading', {
      level: 1,
      name: 'Mes actions sauvegardées',
    });
  }

  get helpButton(): Locator {
    return this.page.getByRole('button', { name: 'Comment ça marche ?' });
  }

  tourStep(title: string): Locator {
    return this.page.getByRole('alertdialog', { name: title, exact: true });
  }

  get tourDialogs(): Locator {
    return this.page.getByRole('alertdialog');
  }

  get tourProgress(): Locator {
    return this.tourDialogs.getByRole('progressbar', {
      name: 'Progression de la visite',
    });
  }

  tourButton(name: TourButtonName): Locator {
    return this.tourDialogs.getByRole('button', { name });
  }

  async waitForLeviersLoaded(): Promise<void> {
    await expect(this.levierButtons.first()).toBeVisible();
    await expect(this.preselectionLink).toBeVisible();
  }

  async openPreselection(): Promise<void> {
    await this.preselectionLink.click();
    await expect(this.preselectionTitle).toBeVisible();
  }

  async backToPriorisation(): Promise<void> {
    await this.page
      .getByRole('link', { name: 'Aide à la priorisation', exact: true })
      .click();
    await expect(this.title).toBeVisible();
  }

  get emptyPreselectionMessage(): Locator {
    return this.page.getByText("Aucune action sauvegardée pour l'instant");
  }

  get mostImportantLevierLink(): Locator {
    return this.page.getByRole('link', {
      name: 'Afficher le levier le plus important',
    });
  }

  get preselectedCards(): Locator {
    return this.page.getByRole('listitem').filter({
      has: this.page.getByRole('heading', { level: 2 }),
    });
  }

  preselectedCard(titre: string): Locator {
    return this.preselectedCards.filter({
      has: this.page.getByRole('heading', { level: 2, name: titre }),
    });
  }

  async chooseFilter(
    group: 'Tous les leviers' | 'Toutes les catégories',
    optionValue: LevierId | CategorieAction
  ): Promise<void> {
    await this.page
      .getByRole('group', { name: group })
      .getByRole('button', { name: 'ouvrir le menu' })
      .click();
    await this.page.getByTestId(optionValue).click();
  }

  addToPlanButton(titre: string): Locator {
    return this.preselectedCard(titre).getByRole('button', {
      name: /^Ajouter à « /,
    });
  }

  otherPlansButton(titre: string): Locator {
    return this.preselectedCard(titre).getByRole('button', {
      name: 'Autres actions',
    });
  }

  planMenuEntry(planNom: string): Locator {
    return this.page.getByRole('button', { name: new RegExp(`^${planNom}`) });
  }

  addedToPlanStatus(titre: string, planNom: string): Locator {
    return this.preselectedCard(titre).getByText(`Ajouté à « ${planNom} »`);
  }

  undoAddToPlanButton(titre: string): Locator {
    return this.preselectedCard(titre).getByRole('button', {
      name: 'Annuler',
    });
  }

  waitForFicheCreated(): Promise<unknown> {
    return this.page.waitForResponse(
      (response) =>
        response.url().includes('plans.fiches.create') && response.ok()
    );
  }

  waitForFicheDeleted(): Promise<unknown> {
    return this.page.waitForResponse(
      (response) =>
        response.url().includes('plans.fiches.delete') && response.ok()
    );
  }

  async openLevier(nom: Levier): Promise<void> {
    await this.levierButtons
      .filter({ has: this.page.getByText(nom, { exact: true }) })
      .first()
      .click();
    await expect(this.levierPanel(nom)).toBeVisible();
  }

  pertinenceToggle(nom: Levier): Locator {
    return this.levierPanel(nom).getByRole('group', {
      name: `Pertinence du levier ${nom}`,
      exact: true,
    });
  }

  pertinenceButton(nom: Levier, action: PertinenceToggleLabel): Locator {
    return this.pertinenceToggle(nom).getByRole('button', {
      name: action,
    });
  }

  async waitForPertinenceSaved({
    levierId,
    pertinence,
  }: {
    levierId: LevierId;
    pertinence: Pertinence;
  }): Promise<void> {
    const upsertResponse = await this.page.waitForResponse((response) => {
      const payload = response.request().postData() ?? '';
      return (
        response.url().includes('collectivites.pertinenceLeviers.upsert') &&
        payload.includes(`"${levierId}"`) &&
        payload.includes(`"${pertinence}"`) &&
        !payload.includes('"categorie"')
      );
    });
    expect(upsertResponse.ok()).toBe(true);
  }

  waitForPertinencesReloaded(): Promise<unknown> {
    return this.page.waitForResponse((response) =>
      response.url().includes('collectivites.pertinenceLeviers.list')
    );
  }

  async delayPertinenceSave({
    saveIndex,
    delayMs,
  }: {
    saveIndex: number;
    delayMs: number;
  }): Promise<void> {
    let saveCount = 0;
    await this.page.route(UPSERT_URL_PATTERN, async (route) => {
      const isSaveToDelay = saveCount === saveIndex;
      saveCount += 1;
      if (isSaveToDelay) {
        await new Promise((resolve) => setTimeout(resolve, delayMs));
      }
      await route.continue();
    });
  }

  async failEveryPertinenceSave(): Promise<void> {
    await this.page.route(UPSERT_URL_PATTERN, (route) =>
      route.fulfill({ status: 500 })
    );
  }

  recordPertinenceTraffic(): PertinenceTrafficEvent[] {
    const events: PertinenceTrafficEvent[] = [];
    this.page.on('request', (request) => {
      if (request.url().includes('collectivites.pertinenceLeviers.list')) {
        events.push('list-request');
      }
    });
    this.page.on('response', (response) => {
      if (response.url().includes('collectivites.pertinenceLeviers.upsert')) {
        events.push('upsert-response');
      }
    });
    return events;
  }

  async open(collectiviteId: number): Promise<void> {
    await this.page.goto(`/collectivite/${collectiviteId}/priorisation`);
  }

  async goto(collectiviteId: number): Promise<void> {
    await this.stubTrajectoireLeviers([]);
    await this.gotoWithoutTrajectoire(collectiviteId);
  }

  async gotoWithLevierPotentiel({
    collectiviteId,
    nom,
  }: {
    collectiviteId: number;
    nom: Levier;
  }): Promise<void> {
    await this.stubTrajectoireLeviers([{ nom, objectifReduction: -100 }]);
    await this.gotoWithoutTrajectoire(collectiviteId);
  }

  async gotoWithoutTrajectoire(collectiviteId: number): Promise<void> {
    await this.open(collectiviteId);
    await expect(this.title).toBeVisible();
  }
}
