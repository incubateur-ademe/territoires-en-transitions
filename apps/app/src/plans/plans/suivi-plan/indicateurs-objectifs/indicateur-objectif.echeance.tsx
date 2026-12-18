import { appLabels } from '@/app/labels/catalog';
import { AvancementObjectif } from '@tet/domain/plans';
import { Badge } from '@tet/ui';

/**
 * Le verdict d'un objectif dont l'échéance est passée, ou déjà mesurée par un
 * résultat : il n'y a plus de tendance à prolonger.
 */
export const IndicateurObjectifEcheance = ({
  avancement: { etat, cible, dernier },
  formatValeur,
}: {
  avancement: AvancementObjectif;
  formatValeur: (valeur: number) => string;
}) => (
  <div
    className="px-3 py-2.5 rounded-md border border-primary-3 bg-primary-0"
    data-test="plans.suivi.indicateurs-objectifs.echeance"
  >
    <Badge
      title={
        etat === 'echeance-atteinte'
          ? appLabels.indicateursObjectifsEcheanceAtteinte(cible.annee)
          : appLabels.indicateursObjectifsEcheanceManquee(
              cible.annee,
              formatValeur(dernier.valeur),
              formatValeur(cible.valeur)
            )
      }
      variant={etat === 'echeance-atteinte' ? 'success' : 'error'}
      type="solid"
      size="sm"
      uppercase={false}
      trim={false}
      dataTest="plans.suivi.indicateurs-objectifs.echeance-verdict"
    />
  </div>
);
