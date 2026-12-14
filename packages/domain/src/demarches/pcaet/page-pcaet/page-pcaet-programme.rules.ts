import type { Priorite } from '../../../plans/fiches/priorite.enum.schema';
import type { Statut } from '../../../plans/fiches/statut.enum.schema';
import type { PlanStatus } from '../../../plans/plans/plan-status.enum.schema';
import type {
  PagePcaetFiche,
  PagePcaetProgramme,
} from './page-pcaet-programme.types';

export type PagePcaetFicheSource = {
  id: number;
  titre: string | null;
  priorite: Priorite | null;
  statut: Statut | null;
  dateDebut: string | null;
  dateFin: string | null;
  pilotes: { nom: string }[];
  modifiedAt: string;
  jauge: number;
  jaugeModifiedAt: string | null;
};

type PlanContenuSource = {
  id: number;
  nom: string | null;
  status: PlanStatus;
  fiches: { id: number }[];
  axes: {
    id: number;
    nom: string | null;
    depth: number;
    fiches: { id: number }[];
  }[];
};

export const toPagePcaetFiche = (
  fiche: PagePcaetFicheSource
): PagePcaetFiche => ({
  id: fiche.id,
  titre: fiche.titre,
  priorite: fiche.priorite,
  statut: fiche.statut,
  dateDebut: fiche.dateDebut,
  dateFin: fiche.dateFin,
  pilotes: fiche.pilotes.map(({ nom }) => ({ nom })),
  modifieLe: fiche.modifiedAt,
  jauge: fiche.jauge,
  jaugeModifieeLe: fiche.jaugeModifiedAt,
});

export const toPagePcaetProgramme = (
  plans: PlanContenuSource[],
  fichesPubliques: Map<number, PagePcaetFicheSource>
): PagePcaetProgramme => {
  const toFiches = (fiches: { id: number }[]) =>
    fiches.flatMap(({ id }) => {
      const fiche = fichesPubliques.get(id);
      return fiche ? [toPagePcaetFiche(fiche)] : [];
    });

  return {
    plans: plans.map((plan) => {
      const fiches = toFiches(plan.fiches);
      const axes = plan.axes.map((axe) => ({
        id: axe.id,
        nom: axe.nom,
        depth: axe.depth,
        fiches: toFiches(axe.fiches),
      }));
      const ficheIds = new Set(
        [fiches, ...axes.map((axe) => axe.fiches)].flatMap((liste) =>
          liste.map(({ id }) => id)
        )
      );
      return {
        id: plan.id,
        nom: plan.nom,
        status: plan.status,
        nbFiches: ficheIds.size,
        fiches,
        axes,
      };
    }),
  };
};
