'use client';

import { makeDemandesAvisUrl } from '@/app/app/paths';
import { ErreurAccesPage } from '@/app/demarches/pcaet/erreur-acces/erreur-acces.page';
import { appLabels } from '@/app/labels/catalog';
import SpinnerLoader from '@/app/ui/shared/SpinnerLoader';
import {
  Input,
  PageHeader,
  Select,
  Table,
  TableEmpty,
  TableHead,
  TableHeaderCell,
  TableRow,
} from '@tet/ui';
import { parseAsString, useQueryState } from 'nuqs';
import { JSX, useState } from 'react';
import { CartographieLigneRow } from './cartographie-ligne.row';
import { useCartographieAccess } from './data/use-cartographie-access';
import { useListCartographieLignes } from './data/use-list-cartographie-lignes';

const COLONNES = [
  {
    id: 'collectivite',
    titre: appLabels.cartographiePcaetColonneCollectivite,
    className: 'w-64',
  },
  {
    id: 'region',
    titre: appLabels.cartographiePcaetColonneRegion,
    className: 'w-44',
  },
  {
    id: 'plateforme',
    titre: appLabels.cartographiePcaetColonnePlateforme,
    className: 'w-48',
  },
  {
    id: 'statut',
    titre: appLabels.cartographiePcaetColonneStatutDeclare,
    className: 'w-48',
  },
  {
    id: 'date',
    titre: appLabels.cartographiePcaetColonneDate,
    className: 'w-40',
  },
  {
    id: 'publie',
    titre: appLabels.cartographiePcaetColonnePublie,
    className: 'w-48',
  },
  {
    id: 'modification',
    titre: appLabels.cartographiePcaetColonneModification,
    className: 'w-56',
  },
  { id: 'actions', titre: '', className: 'w-16' },
];

const normalise = (texte: string) =>
  texte.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

export const CartographiePcaetPage = ({
  collectiviteId,
}: {
  collectiviteId: number;
}): JSX.Element => {
  const access = useCartographieAccess({ collectiviteId });
  const { lignes, regions, canMutate, isLoading } = useListCartographieLignes({
    collectiviteId,
    enabled: access.canRead,
  });
  const [regionCode, setRegionCode] = useQueryState('region', parseAsString);
  const [recherche, setRecherche] = useState('');

  if (access.isLoading) {
    return <SpinnerLoader className="m-auto" />;
  }
  if (!access.canRead) {
    return (
      <ErreurAccesPage
        dashboardHref={makeDemandesAvisUrl({ collectiviteId })}
      />
    );
  }

  const termes = normalise(recherche.trim());
  const lignesFiltrees = lignes.filter(
    (ligne) =>
      (!regionCode || ligne.regionCode === regionCode) &&
      (!termes || normalise(ligne.nom).includes(termes))
  );

  return (
    <div className="flex flex-col gap-8">
      <PageHeader>
        <PageHeader.Title>{appLabels.cartographiePcaetTitre}</PageHeader.Title>
        <PageHeader.Subtitle>
          {appLabels.cartographiePcaetDescription}
        </PageHeader.Subtitle>
      </PageHeader>

      <div className="flex flex-wrap gap-4">
        <div className="w-full max-w-sm">
          <Input
            type="search"
            value={recherche}
            onChange={(e) => setRecherche(e.target.value)}
            onSearch={setRecherche}
            placeholder={appLabels.cartographiePcaetRecherche}
          />
        </div>
        {regions.length > 1 && (
          <div className="w-full max-w-sm">
            <Select
              dataTest="demarches.cartographie-pcaet.region"
              options={regions.map(({ code, libelle }) => ({
                value: code,
                label: libelle,
              }))}
              values={regionCode ?? undefined}
              onChange={(code) => setRegionCode(code ? String(code) : null)}
              isSearcheable
              placeholder={appLabels.cartographiePcaetToutesRegions}
            />
          </div>
        )}
      </div>

      {isLoading ? (
        <SpinnerLoader className="m-auto" />
      ) : (
        <div className="overflow-x-auto">
          <Table className="min-w-[1200px]">
            <TableHead>
              <TableRow>
                {COLONNES.map(({ id, titre, className }) => (
                  <TableHeaderCell
                    key={id}
                    className={className}
                    title={titre}
                  />
                ))}
              </TableRow>
            </TableHead>
            <tbody>
              {lignesFiltrees.length === 0 ? (
                <TableEmpty
                  columnIds={COLONNES.map(({ id }) => id)}
                  title={appLabels.cartographiePcaetAucuneCollectivite}
                />
              ) : (
                lignesFiltrees.map((ligne) => (
                  <CartographieLigneRow
                    key={ligne.collectiviteId}
                    collectiviteId={collectiviteId}
                    ligne={ligne}
                    canMutate={canMutate}
                  />
                ))
              )}
            </tbody>
          </Table>
        </div>
      )}
    </div>
  );
};
