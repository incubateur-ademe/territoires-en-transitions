import { PermissionOperation } from './permission-operation.enum.schema';
import {
  AuditRole,
  CollectiviteRole,
  PlatformRole,
  UserRole,
} from './user-role.enum.schema';

const visiteurVerifiePermissions: readonly PermissionOperation[] = [
  'collectivites.read',
  'collectivites.membres.read',
  'collectivites.tags.read',
  'collectivites.documents.read',
  'referentiels.read',
  'plans.read',
  'plans.fiches.read',
  'indicateurs.indicateurs.read',
  'indicateurs.valeurs.read',
  'demarches.pcaet.read',
];

const collectiviteLecturePermissions: readonly PermissionOperation[] = [
  ...visiteurVerifiePermissions,

  'collectivites.read_confidentiel',
  'collectivites.documents.read_confidentiel',
  'referentiels.read_confidentiel',
  'referentiels.discussions.read',
  'referentiels.discussions.mutate',
  'plans.read_confidentiel',
  'plans.fiches.read_confidentiel',
  'plans.export',
  'indicateurs.indicateurs.read_confidentiel',
  'indicateurs.valeurs.read_confidentiel',
];

const collectiviteEditionPermissions: readonly PermissionOperation[] = [
  ...collectiviteLecturePermissions,

  // Un utilisateur en édition peut personnaliser son propre tableau de bord
  // (cf. RLS `have_edition_acces` sur `tableau_de_bord_module`).
  'collectivites.tableau-de-bord-personnel.mutate',
  'collectivites.tableau-de-bord.mutate',
  'collectivites.priorisation.read',
  'collectivites.membres.mutate_conseillers_referents',
  'collectivites.tags.mutate',
  'collectivites.tags.manage_personnes',
  'collectivites.documents.mutate',
  'referentiels.mutate',
  'referentiels.labellisations.request',
  'plans.mutate',
  'plans.fiches.create',
  'plans.fiches.update',
  'plans.fiches.bulk_update',
  'plans.fiches.delete',
  'plans.fiches.import',
  'indicateurs.indicateurs.create',
  'indicateurs.indicateurs.update',
  'indicateurs.indicateurs.delete',
  'indicateurs.valeurs.mutate',
  'indicateurs.vues.read',
  'indicateurs.vues.mutate',
  'demarches.pcaet.mutate',
];

const collectiviteAdminPermissions: readonly PermissionOperation[] = [
  ...collectiviteEditionPermissions,

  'collectivites.membres.mutate',
  'collectivites.pertinence-leviers.mutate',
  'demarches.pcaet.mutate_pilotes_any_status',
];

export const permissionsByRole: Record<UserRole, PermissionOperation[]> = {
  [PlatformRole.CONNECTED]: [],
  [PlatformRole.VERIFIED]: [...visiteurVerifiePermissions],
  [PlatformRole.SUPPORT]: [
    'users.authorizations.mutate_super_admin_role',
    'utils.mcp.read',
    // Écritures de l'assistant (segments Crisp) : le rôle support seul, le
    // mode super admin n'y donne pas droit.
    'utils.mcp.mutate',
    'users.delete',
  ],
  [PlatformRole.SUPER_ADMIN]: [
    ...collectiviteAdminPermissions,

    'demarches.pcaet.read_instruction',
    'collectivites.mutate',
    'plans.import.mutate',
    'plans.fiches.import_in_parallel',
    'plans.fiches.import_without_daily_quota',
    'labellisations.admin',
    'plans.fiches.import_resume',
    'referentiels.labellisations.mutate_documents',
    'shared.actions-de-reference.mutate',
    'utils.banner.mutate',
    'utils.mcp.read',
  ],
  [PlatformRole.ADEME]: [
    ...visiteurVerifiePermissions,

    'referentiels.discussions.read',

    'indicateurs.indicateurs.read_confidentiel',
    'indicateurs.valeurs.read_confidentiel',
  ],
  [PlatformRole.TETE_ADMIN]: ['labellisations.admin'],
  [PlatformRole.TETE_AUDITEUR]: [],
  [CollectiviteRole.LECTURE]: [
    ...collectiviteLecturePermissions,
    'indicateurs.vues.read',
  ],
  [CollectiviteRole.EDITION]: [...collectiviteEditionPermissions],
  [CollectiviteRole.ADMIN]: [...collectiviteAdminPermissions],
  [CollectiviteRole.EDITION_FICHES_INDICATEURS]: [
    ...collectiviteLecturePermissions.filter(
      (p) => p !== 'plans.read' && p !== 'plans.read_confidentiel'
    ),

    'plans.fiches.update_piloted_by_me',
    'indicateurs.indicateurs.update_piloted_by_me',
    'indicateurs.valeurs.mutate_piloted_by_me',
    'indicateurs.vues.read',
    'indicateurs.vues.mutate',

    'collectivites.tags.mutate',
    'collectivites.documents.mutate',
  ],
  [AuditRole.AUDITEUR_AUDIT_NON_DEMARRE]: [
    ...collectiviteLecturePermissions,

    'referentiels.labellisations.start_audit',
  ],
  [AuditRole.AUDITEUR]: [
    ...collectiviteLecturePermissions,

    'referentiels.mutate',
    'referentiels.labellisations.validate_audit',
    'referentiels.labellisations.mutate_action_audit_statut',

    'collectivites.documents.mutate',
    'indicateurs.indicateurs.create',
    'indicateurs.indicateurs.update',
    'indicateurs.indicateurs.delete',
    'indicateurs.valeurs.mutate',
  ],
  [AuditRole.AUDITEUR_AUDIT_VALIDE]: [
    ...collectiviteLecturePermissions,

    'collectivites.documents.mutate',
  ],
};
