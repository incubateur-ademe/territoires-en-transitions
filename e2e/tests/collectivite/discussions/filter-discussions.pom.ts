import { Locator, Page } from '@playwright/test';

export class FilterDiscussionsPom {
  readonly statusSelect: Locator;
  readonly orderBySelect: Locator;
  readonly discussionPanel: Locator;

  constructor(readonly page: Page) {
    this.page = page;
    this.discussionPanel = page.locator(
      '[data-test="ActionCommentsSidePanelContent"]'
    );
    // The selects are within the panel - using more specific selectors
    this.orderBySelect = this.discussionPanel
      .locator('button')
      .filter({ hasText: 'Trier par mesure' });
    this.statusSelect = this.discussionPanel
      .locator('button')
      .filter({ hasText: 'Commentaires ouverts' });
  }

  async closeFirstComment() {
    await this.page
      .getByText('Troisième commentaire sur la mesure')
      .first()
      .hover();
    await this.discussionPanel
      .getByRole('button', { name: 'Fermer' })
      .first()
      .click();
  }

  async selectStatus(status: string) {
    await this.statusSelect.click();

    await this.page
      .locator('button')
      .filter({ hasText: status })
      .first()
      .click();
  }

  async selectOrderBy(orderBy: string) {
    await this.orderBySelect.click();
    await this.page
      .locator('button')
      .filter({ hasText: orderBy })
      .first()
      .click();
  }

  async filterAction(actionId: string) {
    await this.discussionPanel
      .locator('button')
      .filter({ hasText: actionId.substring(0, 4) })
      .first()
      .click();
    await this.page
      .locator('button')
      .filter({ hasText: actionId })
      .first()
      .click();
  }

  async clickOnSubAction(actionId: string) {
    const subAction = this.page.locator(
      `[data-test="SousAction-${actionId}"] div`
    );
    await subAction
      .locator('button')
      .filter({ hasText: 'commentaire' })
      .click();
  }
}
