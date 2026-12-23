import z from 'zod';
import { createEnumObject } from '../../utils/enum.utils';

export const PermissionOperations = [
  // Collectivités
  'collectivites.read',
  'collectivites.read_confidentiel',
  'collectivites.mutate',
  'collectivites.pertinence-leviers.mutate',
  'collectivites.priorisation.read',
  // Tableau de bord
  'collectivites.tableau-de-bord.mutate',
  // Tableau de bord personnel (modules propres à l'utilisateur courant)
  'collectivites.tableau-de-bord-personnel.mutate',
  // Membres
  'collectivites.membres.read',
  'collectivites.membres.mutate',
  // Désigner les conseillers référents (champ estReferent) : édition et admin
  'collectivites.membres.mutate_conseillers_referents',
  // Tags
  'collectivites.tags.read',
  'collectivites.tags.mutate',
  'collectivites.tags.manage_personnes',
  // Documents
  'collectivites.documents.read',
  'collectivites.documents.read_confidentiel',
  'collectivites.documents.mutate',

  // Référentiels
  'referentiels.read',
  'referentiels.read_confidentiel',
  'referentiels.mutate',
  'referentiels.labellisations.request',
  'referentiels.labellisations.start_audit',
  'referentiels.labellisations.validate_audit',
  'referentiels.labellisations.mutate_action_audit_statut',
  'referentiels.labellisations.mutate_documents',
  'referentiels.discussions.read',
  'referentiels.discussions.mutate',

  // Plans
  'plans.read',
  'plans.read_confidentiel',
  'plans.mutate',
  'plans.export',
  'plans.import.mutate',

  // Démarches
  'demarches.pcaet.read',
  'demarches.pcaet.read_instruction',
  'demarches.pcaet.mutate',
  'demarches.pcaet.mutate_pilotes_any_status',

  // Fiches actions
  'plans.fiches.read',
  'plans.fiches.read_confidentiel',
  'plans.fiches.create',
  'plans.fiches.update',
  'plans.fiches.update_piloted_by_me',
  'plans.fiches.bulk_update',
  'plans.fiches.delete',
  'plans.fiches.import',
  'plans.fiches.import_in_parallel',
  'plans.fiches.import_without_daily_quota',
  'plans.fiches.import_resume',

  // Indicateurs
  'indicateurs.indicateurs.read',
  'indicateurs.indicateurs.read_confidentiel',
  'indicateurs.indicateurs.create',
  'indicateurs.indicateurs.update',
  'indicateurs.indicateurs.update_piloted_by_me',
  'indicateurs.indicateurs.delete',
  'indicateurs.valeurs.read',
  'indicateurs.valeurs.read_confidentiel',
  'indicateurs.valeurs.mutate',
  'indicateurs.valeurs.mutate_piloted_by_me',
  'indicateurs.vues.read',
  'indicateurs.vues.mutate',

  // Utilisateurs
  'users.authorizations.mutate_super_admin_role',
  'users.delete',

  // Labellisations (administration par le programme TETE)
  'labellisations.admin',

  // Utils
  'utils.banner.mutate',
  'utils.mcp.read',
  'utils.mcp.mutate',

  // Shared
  'shared.actions-de-reference.mutate',
] as const;

export const permissionOperationEnumSchema = z.enum(PermissionOperations);

export type PermissionOperation = (typeof PermissionOperations)[number];

export const PermissionOperationEnum = createEnumObject(PermissionOperations);
