import { Injectable } from '@nestjs/common';
import { ficheActionSecteurAttributionTable } from '@tet/backend/plans/fiches/fiche-secteurs/fiche-action-secteur-attribution.table';
import { axeTable } from '@tet/backend/plans/fiches/shared/models/axe.table';
import { ficheActionAxeTable } from '@tet/backend/plans/fiches/shared/models/fiche-action-axe.table';
import { ficheActionTable } from '@tet/backend/plans/fiches/shared/models/fiche-action.table';
import { Transaction } from '@tet/backend/utils/database/transaction.utils';
import { eq, inArray, sql } from 'drizzle-orm';
import { AvantFiche } from '../models/plan-restructuration';

@Injectable()
export class RevertRestructurationRepository {
  /** Même ordre de verrous que « appliquer » : fiches par id croissant. */
  async lockFiches(ficheIds: number[], tx: Transaction): Promise<void> {
    if (ficheIds.length === 0) return;
    await tx
      .select({ id: ficheActionTable.id })
      .from(ficheActionTable)
      .where(inArray(ficheActionTable.id, ficheIds))
      .orderBy(ficheActionTable.id)
      .for('no key update');
  }

  /**
   * `fiche_action_axe.axe_id` cascade : un lien posé vers un axe créé juste
   * avant sa suppression disparaîtrait sans bruit. Le verrou le fait attendre.
   */
  async lockAxes(axeIds: number[], tx: Transaction): Promise<void> {
    if (axeIds.length === 0) return;
    await tx
      .select({ id: axeTable.id })
      .from(axeTable)
      .where(inArray(axeTable.id, axeIds))
      .orderBy(axeTable.id)
      .for('update');
  }

  /** Verrouillées : une saisie manuelle attend la fin de l'annulation. */
  async lockSecteurAttributions(ficheIds: number[], tx: Transaction) {
    if (ficheIds.length === 0) return [];
    return tx
      .select({
        ficheId: ficheActionSecteurAttributionTable.ficheId,
        origine: ficheActionSecteurAttributionTable.origine,
        modifiedBy: ficheActionSecteurAttributionTable.modifiedBy,
      })
      .from(ficheActionSecteurAttributionTable)
      .where(inArray(ficheActionSecteurAttributionTable.ficheId, ficheIds))
      .orderBy(ficheActionSecteurAttributionTable.ficheId)
      .for('update');
  }

  async listAxeIdsByFiche(
    ficheIds: number[],
    tx: Transaction
  ): Promise<Map<number, number[]>> {
    const byFiche = new Map<number, number[]>();
    if (ficheIds.length === 0) return byFiche;
    const rows = await tx
      .select({
        ficheId: ficheActionAxeTable.ficheId,
        axeId: ficheActionAxeTable.axeId,
      })
      .from(ficheActionAxeTable)
      .where(inArray(ficheActionAxeTable.ficheId, ficheIds));
    for (const { ficheId, axeId } of rows) {
      byFiche.set(ficheId, [...(byFiche.get(ficheId) ?? []), axeId]);
    }
    return byFiche;
  }

  /** Remet toutes les colonnes d'avant, sauf `modified_at` / `modified_by`. */
  async restoreSecteurs(
    ficheId: number,
    avant: AvantFiche['secteurs'],
    tx: Transaction
  ): Promise<void> {
    if (avant === null) {
      await tx
        .delete(ficheActionSecteurAttributionTable)
        .where(eq(ficheActionSecteurAttributionTable.ficheId, ficheId));
      return;
    }
    await tx
      .update(ficheActionSecteurAttributionTable)
      .set({
        origine: avant.origine as 'indisponible',
        secteurs: avant.secteurs as never,
        methode: avant.methode ?? null,
        justification: avant.justification ?? null,
        reponseCommuns: avant.reponseCommuns ?? null,
      })
      .where(eq(ficheActionSecteurAttributionTable.ficheId, ficheId));
  }

  async deleteAxes(axeIds: number[], tx: Transaction): Promise<void> {
    for (const axeId of axeIds) {
      await tx.delete(axeTable).where(eq(axeTable.id, axeId));
    }
  }

  async deleteLignesEcrites(axeIds: number[], tx: Transaction): Promise<void> {
    if (axeIds.length === 0) return;
    const { rows } = await tx.execute<{ exists: boolean }>(
      sql`select to_regclass('reprise_tec.lignes_ecrites') is not null as exists`
    );
    if (!rows[0]?.exists) return;
    await tx.execute(sql`
      delete from reprise_tec.lignes_ecrites
      where table_cible = 'axe'
        and ligne_id = any(${`{${axeIds.join(',')}}`}::bigint[])
    `);
  }
}
