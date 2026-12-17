import type { PlanStatus } from '../../../plans/plans/plan-status.enum.schema';
import type { Priorite } from '../../../plans/fiches/priorite.enum.schema';
import type { Statut } from '../../../plans/fiches/statut.enum.schema';

export type PagePcaetFiche = {
  id: number;
  titre: string | null;
  priorite: Priorite | null;
  statut: Statut | null;
  dateDebut: string | null;
  dateFin: string | null;
  pilotes: { nom: string }[];
  modifieLe: string;
  jauge: number;
  jaugeModifieeLe: string | null;
};

export type PagePcaetProgrammeAxe = {
  id: number;
  nom: string | null;
  depth: number;
  fiches: PagePcaetFiche[];
};

export type PagePcaetProgrammePlan = {
  id: number;
  nom: string | null;
  status: PlanStatus;
  nbFiches: number;
  fiches: PagePcaetFiche[];
  axes: PagePcaetProgrammeAxe[];
};

export type PagePcaetProgramme = {
  plans: PagePcaetProgrammePlan[];
};
