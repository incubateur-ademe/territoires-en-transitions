import { RiInformationFill } from '@remixicon/react';
import { Icon } from '@tet/ui';

/**
 * Bandeau d'exploitation lu au runtime dans `MAINTENANCE_MESSAGE` (texte
 * brut), posé par l'opérateur dans Coolify. Contrairement au bandeau éditable,
 * il ne dépend ni du backend ni de la base : il reste affiché pendant une
 * maintenance, y compris sur la page de connexion.
 */
export function MaintenanceBanner() {
  // Indexation dynamique : relu dans l'environnement du conteneur, pas inliné au build.
  const message = process.env['MAINTENANCE_MESSAGE']?.trim();
  if (!message) {
    return null;
  }

  return (
    <div
      role="alert"
      className="px-6 py-3 bg-warning-2 text-primary-10"
      data-test="banner.maintenance"
    >
      <div className="mx-auto flex max-w-[90rem] items-start justify-center gap-3">
        <span className="flex h-5 shrink-0 items-center">
          <Icon icon={<RiInformationFill />} className="text-warning-1" />
        </span>
        <p className="m-0 min-w-0 text-sm font-normal">{message}</p>
      </div>
    </div>
  );
}
