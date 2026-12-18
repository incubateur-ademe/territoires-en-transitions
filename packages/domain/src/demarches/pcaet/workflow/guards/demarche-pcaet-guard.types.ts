import type { WorkflowGuardResults } from '../../../../utils/workflow/workflow.types';

/**
 * Conditions des transitions, **nommées** ici et **évaluées**
 * côté serveur uniquement (cf. `DemarchePcaetGuardsService`) — le front reçoit
 * leur résultat via l'API.
 *
 * - `estPilote` : l'utilisateur est pilote de la démarche (fallback : si la
 *   démarche n'a aucun pilote à compte utilisateur, tout éditeur est autorisé).
 * - `estSuperAdmin` : l'utilisateur a activé son mode super admin.
 * - `dossierComplet` : pièces amont requises couvertes, lignes requises du
 *   diagnostic renseignées et programme d'actions rattaché, vérifié, avec les
 *   secteurs réglementaires de chaque action renseignés. Sur un dossier
 *   transmis, seules les pièces amont restent attestées par la transmission :
 *   diagnostic et programme d'actions, rouverts après les avis, se revérifient.
 * - `avisTousRendus` : le dossier a au moins une demande d'avis, et chacune a
 *   reçu un avis validé pour chaque titre attendu.
 * - `delaiAvisEcoule` : le délai légal laissé aux instances consultatives est
 *   écoulé. Ne dit rien des avis eux-mêmes : c'est `avisTousRendus` qui s'en
 *   charge, et les deux ouvrent chacune leur transition vers `instruit`.
 * - `pcaetSuivantAdopte` : la collectivité a publié un PCAET adopté après
 *   celui-ci.
 * - `documentsAvalComplets` : les pièces attendues après les avis
 *   (délibération d'adoption…) sont déposées.
 *
 * Ajouter un guard ici oblige à écrire son évaluateur côté serveur : le
 * registre est exhaustif, il ne compilera pas sans.
 */
export type DemarchePcaetGuardId =
  | 'estPilote'
  | 'estSuperAdmin'
  | 'dossierComplet'
  | 'avisTousRendus'
  | 'delaiAvisEcoule'
  | 'pcaetSuivantAdopte'
  | 'documentsAvalComplets';

export type DemarchePcaetGuardResults =
  WorkflowGuardResults<DemarchePcaetGuardId>;
