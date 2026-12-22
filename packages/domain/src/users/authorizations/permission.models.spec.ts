import { describe, expect, it } from 'vitest';
import { permissionsByRole } from './permission.models';
import { CollectiviteRole, PlatformRole } from './user-role.enum.schema';

describe('permissionsByRole', () => {
  it("réserve la consultation de tous les espaces d'instruction au super admin", () => {
    const rolesGranting = Object.entries(permissionsByRole)
      .filter(([, permissions]) =>
        permissions.includes('demarches.pcaet.read_instruction')
      )
      .map(([role]) => role);

    expect(rolesGranting).toEqual([PlatformRole.SUPER_ADMIN]);
  });

  it("n'accorde la désignation des conseillers référents qu'à l'édition et aux admins, pas aux auditeurs", () => {
    const rolesGranting = Object.entries(permissionsByRole)
      .filter(([, permissions]) =>
        permissions.includes(
          'collectivites.membres.mutate_conseillers_referents'
        )
      )
      .map(([role]) => role);

    expect(rolesGranting).toEqual([
      PlatformRole.SUPER_ADMIN,
      CollectiviteRole.EDITION,
      CollectiviteRole.ADMIN,
    ]);
  });

  it("n'accorde la modification des documents de labellisation qu'au super admin", () => {
    const rolesGranting = Object.entries(permissionsByRole)
      .filter(([, permissions]) =>
        permissions.includes('referentiels.labellisations.mutate_documents')
      )
      .map(([role]) => role);

    expect(rolesGranting).toEqual([PlatformRole.SUPER_ADMIN]);
  });

  it("n'accorde « se connecter en tant que » qu'au super admin", () => {
    const rolesGranting = Object.entries(permissionsByRole)
      .filter(([, permissions]) =>
        permissions.includes('users.impersonations.start')
      )
      .map(([role]) => role);

    expect(rolesGranting).toEqual([PlatformRole.SUPER_ADMIN]);
  });

  it("n'accorde l'outil d'import de plan qu'au super admin", () => {
    const rolesGranting = Object.entries(permissionsByRole)
      .filter(([, permissions]) => permissions.includes('plans.import.mutate'))
      .map(([role]) => role);

    expect(rolesGranting).toEqual([PlatformRole.SUPER_ADMIN]);
  });

  it("n'accorde l'administration des labellisations qu'au super admin et au programme TETE, pas au rôle ADEME", () => {
    const rolesGranting = Object.entries(permissionsByRole)
      .filter(([, permissions]) => permissions.includes('labellisations.admin'))
      .map(([role]) => role);

    expect(rolesGranting).toEqual([
      PlatformRole.SUPER_ADMIN,
      PlatformRole.TETE_ADMIN,
    ]);
  });

  it("n'exempte que le super admin de la limite d'un import IA en cours par utilisateur", () => {
    const rolesGranting = Object.entries(permissionsByRole)
      .filter(([, permissions]) =>
        permissions.includes('plans.fiches.import_in_parallel')
      )
      .map(([role]) => role);

    expect(rolesGranting).toEqual([PlatformRole.SUPER_ADMIN]);
  });

  it("n'accorde la reprise d'un import IA en échec qu'au super admin", () => {
    const rolesGranting = Object.entries(permissionsByRole)
      .filter(([, permissions]) =>
        permissions.includes('plans.fiches.import_resume')
      )
      .map(([role]) => role);

    expect(rolesGranting).toEqual([PlatformRole.SUPER_ADMIN]);
  });

  it("n'exempte que le super admin du quota journalier d'import IA", () => {
    const rolesGranting = Object.entries(permissionsByRole)
      .filter(([, permissions]) =>
        permissions.includes('plans.fiches.import_without_daily_quota')
      )
      .map(([role]) => role);

    expect(rolesGranting).toEqual([PlatformRole.SUPER_ADMIN]);
  });

  it("n'accorde la qualification de la pertinence des leviers qu'au super admin et à l'admin de la collectivité", () => {
    const rolesGranting = Object.entries(permissionsByRole)
      .filter(([, permissions]) =>
        permissions.includes('collectivites.pertinence-leviers.mutate')
      )
      .map(([role]) => role);

    expect(rolesGranting).toEqual([
      PlatformRole.SUPER_ADMIN,
      CollectiviteRole.ADMIN,
    ]);
  });

  it("n'ouvre l'aide à la priorisation qu'au super admin, à l'éditeur et à l'admin de la collectivité", () => {
    const rolesGranting = Object.entries(permissionsByRole)
      .filter(([, permissions]) =>
        permissions.includes('collectivites.priorisation.read')
      )
      .map(([role]) => role);

    expect(rolesGranting).toEqual([
      PlatformRole.SUPER_ADMIN,
      CollectiviteRole.EDITION,
      CollectiviteRole.ADMIN,
    ]);
  });

  it("n'accorde le changement des pilotes d'une démarche fermée qu'au super admin et à l'admin de la collectivité", () => {
    const rolesGranting = Object.entries(permissionsByRole)
      .filter(([, permissions]) =>
        permissions.includes('demarches.pcaet.mutate_pilotes_any_status')
      )
      .map(([role]) => role);

    expect(rolesGranting).toEqual([
      PlatformRole.SUPER_ADMIN,
      CollectiviteRole.ADMIN,
    ]);
  });

  it('accorde la lecture publique des démarches à tout utilisateur vérifié', () => {
    expect(permissionsByRole[PlatformRole.VERIFIED]).toContain(
      'demarches.pcaet.read'
    );
    expect(permissionsByRole[CollectiviteRole.LECTURE]).toContain(
      'demarches.pcaet.read'
    );
  });

  it('accorde la lecture des documents confidentiels à tout rôle qui dépose des documents', () => {
    const rolesMutatingWithoutConfidentielRead = Object.entries(
      permissionsByRole
    )
      .filter(([, permissions]) =>
        permissions.includes('collectivites.documents.mutate')
      )
      .filter(
        ([, permissions]) =>
          !permissions.includes('collectivites.documents.read_confidentiel')
      )
      .map(([role]) => role);

    expect(rolesMutatingWithoutConfidentielRead).toEqual([]);
  });
});

describe('permissions des vues indicateurs', () => {
  it('réserve la lecture aux membres et au super admin', () => {
    const roles = Object.entries(permissionsByRole)
      .filter(([, permissions]) =>
        permissions.includes('indicateurs.vues.read')
      )
      .map(([role]) => role);
    expect(roles).toEqual([
      PlatformRole.SUPER_ADMIN,
      CollectiviteRole.LECTURE,
      CollectiviteRole.EDITION,
      CollectiviteRole.ADMIN,
      CollectiviteRole.EDITION_FICHES_INDICATEURS,
    ]);
  });

  it('permet à tous les rôles en écriture de gérer les vues collectives', () => {
    const roles = Object.entries(permissionsByRole)
      .filter(([, permissions]) =>
        permissions.includes('indicateurs.vues.mutate')
      )
      .map(([role]) => role);
    expect(roles).toEqual([
      PlatformRole.SUPER_ADMIN,
      CollectiviteRole.EDITION,
      CollectiviteRole.ADMIN,
      CollectiviteRole.EDITION_FICHES_INDICATEURS,
    ]);
  });
});
