'use client';

import { collectiviteTypeEnum } from '@tet/domain/collectivites';
import {
  getEmpriseTerritoire,
  listLignesVisibles,
  TERRITOIRE_HEXAGONE,
  territoireCarteValues,
  TERRITOIRES_OUTRE_MER,
  typesAvecContourDeSelection,
  VueNationaleModeEnum,
  type ReferentielLabel,
  type TerritoireCarte,
  type VueNationaleActiveLigne,
  type VueNationaleContourSupra,
  type VueNationaleEmprise,
  type VueNationaleLigneCarte,
  type VueNationaleMode,
} from '@tet/domain/demarches';
import { Alert, Button } from '@tet/ui';
import { useQuery } from '@tanstack/react-query';
import dynamic from 'next/dynamic';
import { startTransition, useEffect, useMemo, useRef, useState } from 'react';
import { VueNationaleActiveCard } from './vue-nationale-active.card';
import { getContourCollectivite } from './vue-nationale-actives.action';
import { VueNationaleCarteLegende } from './vue-nationale-carte.legende';
import { VueNationaleCarteOutreMer } from './vue-nationale-carte.outre-mer';
import { VueNationaleCarteResume } from './vue-nationale-carte.resume';
import { VueNationalePcaetCard } from './vue-nationale-pcaet.card';
import { VueNationaleResultatsEntete } from './vue-nationale-resultats.entete';
import type { SelectionCarte } from './vue-nationale.carte';

const VueNationaleCarte = dynamic(() => import('./vue-nationale.carte'), {
  ssr: false,
  loading: () => (
    <div className="size-full flex items-center justify-center text-grey-8">
      Chargement de la carte…
    </div>
  ),
});

const PAS_LISTE = 40;

const formatNombre = Intl.NumberFormat('fr');

const LIBELLES_TERRITOIRE: Partial<Record<TerritoireCarte, string>> = {
  [TERRITOIRE_HEXAGONE]: 'l’Hexagone',
};

const TERRITOIRES_DU_PLUS_PRECIS: TerritoireCarte[] = [
  ...TERRITOIRES_OUTRE_MER,
  TERRITOIRE_HEXAGONE,
];

const getTerritoireAuCentre = (
  zone: VueNationaleEmprise | null,
  emprises: Map<TerritoireCarte, VueNationaleEmprise>
) => {
  if (!zone) return null;
  const longitude = (zone.ouest + zone.est) / 2;
  const latitude = (zone.sud + zone.nord) / 2;
  return (
    TERRITOIRES_DU_PLUS_PRECIS.find((territoire) => {
      const emprise = emprises.get(territoire);
      return (
        emprise &&
        longitude >= emprise.ouest &&
        longitude <= emprise.est &&
        latitude >= emprise.sud &&
        latitude <= emprise.nord
      );
    }) ?? null
  );
};

export type EtatContours = 'chargement' | 'erreur' | 'pret';

type Props = {
  mode: VueNationaleMode;
  referentiel: ReferentielLabel | null;
  lignes: VueNationaleLigneCarte[];
  resultats: VueNationaleLigneCarte[];
  collectivitesActives: VueNationaleActiveLigne[];
  etatContours: EtatContours;
  onRechargerContours: () => void;
  selectionCode: string | null;
  onSelect: (code: string | null) => void;
  onVueListe: () => void;
  onReinitialiser?: () => void;
};

export const VueNationaleCarteSection = ({
  mode,
  referentiel,
  lignes,
  resultats,
  collectivitesActives,
  etatContours,
  onRechargerContours,
  selectionCode,
  onSelect,
  onVueListe,
  onReinitialiser,
}: Props) => {
  const [zoneVisible, setZoneVisible] = useState<VueNationaleEmprise | null>(
    null
  );
  const [limite, setLimite] = useState(PAS_LISTE);
  const listeRef = useRef<HTMLDivElement>(null);
  const [demandeTerritoire, setDemandeTerritoire] = useState<{
    territoire: TerritoireCarte;
    demande: number;
  } | null>(null);

  const estModeActives = mode === VueNationaleModeEnum.ACTIVES;

  const lignesParCode = useMemo(
    () => new Map(lignes.map((ligne) => [ligne.code, ligne])),
    [lignes]
  );

  const formes = useMemo(() => {
    if (!estModeActives) return resultats;
    const codes = new Set(collectivitesActives.map((active) => active.code));
    return lignes.filter((ligne) => codes.has(ligne.code));
  }, [estModeActives, resultats, collectivitesActives, lignes]);

  const codesActifs = useMemo(
    () => new Set(formes.map((ligne) => ligne.code)),
    [formes]
  );

  const horsFiltres = useMemo(
    () => lignes.filter((ligne) => !codesActifs.has(ligne.code)),
    [lignes, codesActifs]
  );

  const contoursSupra = useMemo(
    () =>
      new Map<string, VueNationaleContourSupra>(
        lignes.flatMap((ligne) =>
          ligne.contourSupra ? [[ligne.code, ligne.contourSupra]] : []
        )
      ),
    [lignes]
  );

  const emprisesTerritoires = useMemo(() => {
    const emprises = new Map<TerritoireCarte, VueNationaleEmprise>();
    for (const territoire of territoireCarteValues) {
      const emprise = getEmpriseTerritoire(lignes, territoire);
      if (emprise) emprises.set(territoire, emprise);
    }
    return emprises;
  }, [lignes]);

  const activesCarte = useMemo(
    () =>
      collectivitesActives.map((active) => {
        const territoire =
          active.type === collectiviteTypeEnum.REGION
            ? TERRITOIRES_OUTRE_MER.find((nom) => nom === active.region)
            : undefined;
        return {
          ...active,
          emprise:
            lignesParCode.get(active.code)?.emprise ??
            active.emprise ??
            (territoire ? emprisesTerritoires.get(territoire) : null) ??
            null,
        };
      }),
    [collectivitesActives, lignesParCode, emprisesTerritoires]
  );

  const empriseCible = useMemo(() => {
    const emprise =
      demandeTerritoire &&
      emprisesTerritoires.get(demandeTerritoire.territoire);
    return emprise && demandeTerritoire
      ? { emprise, demande: demandeTerritoire.demande }
      : null;
  }, [demandeTerritoire, emprisesTerritoires]);

  const [recentrage, setRecentrage] = useState(0);

  const centrerSur = (territoire: TerritoireCarte) =>
    setDemandeTerritoire((precedente) => ({
      territoire,
      demande: (precedente?.demande ?? 0) + 1,
    }));

  const selection = estModeActives
    ? null
    : resultats.find((ligne) => ligne.code === selectionCode) ?? null;
  const activeSelectionnee = estModeActives
    ? activesCarte.find((active) => active.code === selectionCode) ?? null
    : null;
  const formeSelectionnee = activeSelectionnee
    ? lignesParCode.get(activeSelectionnee.code) ?? null
    : null;

  const contourSelection = useQuery({
    queryKey: ['vue-nationale-contour-collectivite', activeSelectionnee?.code],
    queryFn: () =>
      activeSelectionnee
        ? getContourCollectivite(activeSelectionnee.code)
        : null,
    enabled:
      !!activeSelectionnee &&
      typesAvecContourDeSelection.includes(activeSelectionnee.type),
    staleTime: Infinity,
  });

  const selectionCarte: SelectionCarte | null = activeSelectionnee
    ? {
        code: activeSelectionnee.code,
        contour: formeSelectionnee?.contour ?? contourSelection.data ?? null,
        contourSupra: formeSelectionnee?.contourSupra ?? null,
        emprise: activeSelectionnee.emprise,
      }
    : selection;
  const codeSelection = selectionCarte?.code ?? null;

  const localiser = (code: string) =>
    code === codeSelection
      ? setRecentrage((precedent) => precedent + 1)
      : onSelect(code);
  const visibles = useMemo(
    () =>
      estModeActives
        ? []
        : listLignesVisibles(resultats, zoneVisible, codeSelection),
    [estModeActives, resultats, zoneVisible, codeSelection]
  );
  const visiblesActives = useMemo(
    () =>
      estModeActives
        ? listLignesVisibles(activesCarte, zoneVisible, codeSelection)
        : [],
    [estModeActives, activesCarte, zoneVisible, codeSelection]
  );
  const nombreVisibles = estModeActives
    ? visiblesActives.length
    : visibles.length;
  const nombreResultats = estModeActives
    ? collectivitesActives.length
    : resultats.length;

  const territoireAuCentre = getTerritoireAuCentre(
    zoneVisible,
    emprisesTerritoires
  );
  const sousTitre = territoireAuCentre
    ? `Visibles sur la carte (${
        LIBELLES_TERRITOIRE[territoireAuCentre] ?? territoireAuCentre
      })`
    : 'Visibles sur la carte';
  const indexSelection = codeSelection
    ? (estModeActives ? visiblesActives : visibles).findIndex(
        (ligne) => ligne.code === codeSelection
      )
    : -1;
  const limiteAffichee = Math.max(limite, indexSelection + 1);
  const restants = nombreVisibles - limiteAffichee;

  useEffect(() => {
    const liste = listeRef.current;
    const code = codeSelection;
    if (!liste || !code) return;
    const element = liste.querySelector(`[data-code="${CSS.escape(code)}"]`);
    if (!element) return;
    const zone = liste.getBoundingClientRect();
    const carte = element.getBoundingClientRect();
    if (carte.top < zone.top) {
      liste.scrollTop -= zone.top - carte.top;
    } else if (carte.bottom > zone.bottom) {
      liste.scrollTop += Math.min(
        carte.bottom - zone.bottom,
        carte.top - zone.top
      );
    }
  }, [codeSelection, visibles, visiblesActives]);

  return (
    <div className="flex flex-col-reverse lg:flex-row gap-6">
      <section
        aria-labelledby="vue-nationale-carte-liste-titre"
        className="flex flex-col gap-3 lg:w-[440px] shrink-0 lg:h-[784px]"
      >
        <VueNationaleResultatsEntete
          id="vue-nationale-carte-liste-titre"
          nombre={etatContours === 'pret' ? nombreVisibles : nombreResultats}
          sousTitre={
            etatContours === 'pret'
              ? sousTitre
              : etatContours === 'chargement'
              ? 'Chargement des contours de la carte…'
              : 'La carte n’a pas pu être chargée.'
          }
          onReinitialiser={onReinitialiser}
        />
        {etatContours === 'pret' && nombreVisibles === 0 && (
          <div className="flex flex-col items-start gap-2 p-6 rounded-xl bg-primary-1">
            <span className="font-bold text-primary-9">
              Aucun résultat ne correspond
            </span>
            <span className="text-sm">
              Dézoomez ou déplacez la carte, ou modifiez les filtres.
            </span>
          </div>
        )}
        {nombreVisibles > 0 && (
          <div
            ref={listeRef}
            className="flex flex-col gap-3 p-1 lg:flex-1 lg:min-h-0 lg:overflow-y-auto [scrollbar-width:thin]"
          >
            <ul className="flex flex-col gap-3 m-0 p-0 list-none">
              {visiblesActives.slice(0, limiteAffichee).map((ligne) => (
                <li key={ligne.code} data-code={ligne.code} className="p-0">
                  <VueNationaleActiveCard
                    ligne={ligne}
                    isSelected={ligne.code === codeSelection}
                    onLocate={() => localiser(ligne.code)}
                  />
                </li>
              ))}
              {visibles.slice(0, limiteAffichee).map((ligne) => (
                <li key={ligne.code} data-code={ligne.code} className="p-0">
                  <VueNationalePcaetCard
                    ligne={ligne}
                    mode={mode}
                    isSelected={ligne.code === codeSelection}
                    onLocate={() => localiser(ligne.code)}
                  />
                </li>
              ))}
            </ul>
            {restants > 0 && (
              <div className="flex flex-col items-center gap-2 pt-3">
                <Button
                  variant="outlined"
                  size="sm"
                  onClick={() => setLimite((valeur) => valeur + PAS_LISTE)}
                >
                  {`Charger ${Math.min(PAS_LISTE, restants)} ${
                    restants > 1 ? 'résultats' : 'résultat'
                  } de plus (${formatNombre.format(restants)} ${
                    restants > 1 ? 'restants' : 'restant'
                  })`}
                </Button>
                <span className="text-xs text-grey-8">
                  {`${formatNombre.format(
                    limiteAffichee
                  )} sur ${formatNombre.format(
                    nombreVisibles
                  )} résultats affichés`}
                </span>
              </div>
            )}
          </div>
        )}
      </section>

      <div className="relative h-[480px] lg:h-[784px] grow min-w-0 rounded-xl overflow-hidden border border-primary-3 bg-primary-2">
        <VueNationaleCarte
          mode={mode}
          referentiel={referentiel}
          actives={formes}
          horsFiltres={horsFiltres}
          selection={selectionCarte}
          contoursSupra={contoursSupra}
          empriseInitiale={emprisesTerritoires.get(TERRITOIRE_HEXAGONE) ?? null}
          empriseCible={empriseCible}
          resume={
            selection && (
              <VueNationaleCarteResume
                ligne={selection}
                mode={mode}
                onClose={() => onSelect(null)}
              />
            )
          }
          recentrage={recentrage}
          onSelect={localiser}
          onZoneVisibleChange={(zone) =>
            startTransition(() => setZoneVisible(zone))
          }
        />
        <VueNationaleCarteLegende mode={mode} referentiel={referentiel} />
        <VueNationaleCarteOutreMer
          mode={mode}
          referentiel={referentiel}
          lignes={lignes}
          codesActifs={codesActifs}
          onSelectTerritoire={centrerSur}
        />
        <p className="absolute bottom-4 right-4 z-[1000] max-w-[calc(100%-7rem)] mb-0 px-1.5 py-0.5 rounded bg-white/80 text-xs text-grey-8 pointer-events-none">
          Zoomez à la molette ou à deux doigts · Cliquez sur un territoire pour
          en savoir plus
        </p>
        {etatContours === 'erreur' && (
          <div
            role="alert"
            className="absolute inset-0 z-[1002] flex items-center justify-center p-6 bg-white/90"
          >
            <Alert
              state="error"
              title="Les contours de la carte n’ont pas pu être chargés."
              className="max-w-md"
              footer={
                <div className="flex flex-wrap gap-2">
                  <Button size="sm" onClick={onRechargerContours}>
                    Réessayer
                  </Button>
                  <Button size="sm" variant="outlined" onClick={onVueListe}>
                    Afficher la liste
                  </Button>
                </div>
              }
            />
          </div>
        )}
        {etatContours === 'chargement' && (
          <div className="absolute inset-0 z-[1002] flex items-center justify-center p-6 bg-white/60 pointer-events-none">
            <Alert
              state="info"
              customIcon="loader-3-line"
              title="Chargement des contours de la carte…"
            />
          </div>
        )}
      </div>
    </div>
  );
};
