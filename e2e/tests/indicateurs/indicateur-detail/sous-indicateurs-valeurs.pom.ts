import { expect, Locator, Page } from '@playwright/test';
import { IndicateurPeriodes } from '@tet/domain/indicateurs';
import { IndicateurValeursPom } from './indicateur-valeurs.pom';

type ChampValeur = 'Résultat' | 'Objectif';

const TOTAL_ROW_TITLE = 'Total (données de la collectivité)';
const COLLECTIVITE_GROUP_ROW_TITLE = 'Données de la collectivité';

export class SousIndicateursValeursPom {
  private readonly valeurs: IndicateurValeursPom;
  readonly table: Locator;

  constructor(readonly page: Page) {
    this.valeurs = new IndicateurValeursPom(page);
    this.table = this.valeurs.table;
  }

  row(titre: string) {
    return this.table.getByRole('row').filter({
      has: this.page.getByRole('rowheader', { name: titre }),
    });
  }

  totalRow() {
    return this.row(TOTAL_ROW_TITLE);
  }

  collectiviteGroupRow() {
    return this.row(COLLECTIVITE_GROUP_ROW_TITLE);
  }

  async gotoPredefini(collectiviteId: number, identifiantReferentiel: string) {
    const [groupe] = identifiantReferentiel.split('_');
    await this.page.goto(
      `/collectivite/${collectiviteId}/indicateurs/${groupe}/${identifiantReferentiel}`
    );
    await expect(this.collectiviteGroupRow()).toBeVisible();
  }

  cell(row: Locator, annee: number) {
    return row.locator(
      `td[data-periode="${IndicateurPeriodes.fromYear(annee).dateDebut}"]`
    );
  }

  private fieldLabel(annee: number, champ: ChampValeur) {
    return `${champ} — ${IndicateurPeriodes.format(
      IndicateurPeriodes.fromYear(annee)
    )}`;
  }

  valueButton(row: Locator, annee: number, champ: ChampValeur) {
    return this.cell(row, annee).getByRole('button', {
      name: this.fieldLabel(annee, champ),
      exact: true,
    });
  }

  valueInput(row: Locator, annee: number, champ: ChampValeur) {
    return this.cell(row, annee).getByRole('textbox', {
      name: this.fieldLabel(annee, champ),
      exact: true,
    });
  }

  async openField(row: Locator, annee: number, champ: ChampValeur) {
    await this.valueButton(row, annee, champ).click();
    await expect(this.valueInput(row, annee, champ)).toBeVisible();
  }

  async saveValeur({
    row,
    annee,
    champ,
    value,
  }: {
    row: Locator;
    annee: number;
    champ: ChampValeur;
    value: string;
  }) {
    await this.openField(row, annee, champ);
    const input = this.valueInput(row, annee, champ);
    await input.fill(value);
    const response = this.valeurs.waitForUpsertValeurResponse();
    await input.press('Enter');
    await response;
    await expect(input).toHaveCount(0);
  }
}
