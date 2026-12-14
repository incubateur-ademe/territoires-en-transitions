'use client';

import {
  formatEvolutionObjectifLongTerme,
  listPagePcaetGraphiques,
  PCAET_DIAGNOSTIC_INDICATEURS_REQUIRED_OBJECTIF_YEARS,
  toPcaetDiagnosticVue,
  type PagePcaetDiagnostic,
  type PagePcaetGraphique,
} from '@tet/domain/demarches';
import { Card } from '@tet/ui';
import { DemarcheSection, VulnerabiliteTable } from '@tet/views';
import { PagePcaetGraphiqueCourbe } from './page-pcaet-graphique.courbe';
import { PagePcaetGraphiqueLegende } from './page-pcaet-graphique.legende';

const GraphiqueCard = ({ graphique }: { graphique: PagePcaetGraphique }) => (
  <Card
    className="p-4 gap-2 font-normal"
    dataTest={`pcaet-public.graphique-${graphique.identifiantReferentiel}`}
  >
    <h3 className="mb-0 text-sm font-bold text-primary-9">
      {graphique.titre}{' '}
      <span className="font-normal text-grey-7">({graphique.unite})</span>
    </h3>
    <PagePcaetGraphiqueCourbe graphique={graphique} />
    {graphique.evolution && (
      <p className="mb-0 text-xs text-grey-8">
        {formatEvolutionObjectifLongTerme(graphique.evolution)}
      </p>
    )}
  </Card>
);

export const PagePcaetDiagnosticSection = ({
  diagnostic,
}: {
  diagnostic: PagePcaetDiagnostic;
}) => {
  const graphiques = listPagePcaetGraphiques(diagnostic);
  const { vulnerabilite } = toPcaetDiagnosticVue(diagnostic);

  return (
    <div className="flex flex-col gap-6">
      <DemarcheSection
        title="Diagnostic et objectifs stratégiques"
        description="Résultats du diagnostic et objectifs de la stratégie territoriale, tous secteurs confondus."
      >
        {graphiques.length === 0 ? (
          <p className="mb-0 text-sm text-grey-8">
            Aucun résultat ni objectif renseigné pour ce PCAET.
          </p>
        ) : (
          <>
            <PagePcaetGraphiqueLegende
              detailObjectifs={PCAET_DIAGNOSTIC_INDICATEURS_REQUIRED_OBJECTIF_YEARS.join(
                ', '
              )}
            />
            <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
              {graphiques.map((graphique) => (
                <GraphiqueCard
                  key={graphique.identifiantReferentiel}
                  graphique={graphique}
                />
              ))}
            </div>
          </>
        )}
      </DemarcheSection>
      {vulnerabilite.lignes.length > 0 && (
        <DemarcheSection
          title="Vulnérabilité du territoire"
          description="Niveaux de vulnérabilité par thématique et objectifs d’adaptation aux horizons 2050 et 2100."
        >
          <div className="max-xl:overflow-x-auto">
            <VulnerabiliteTable
              vulnerabilite={{
                thematiques: vulnerabilite.thematiques,
                lignes: vulnerabilite.lignes,
              }}
            />
          </div>
        </DemarcheSection>
      )}
    </div>
  );
};
