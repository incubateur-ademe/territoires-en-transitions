import {
  collectivitePcaetObligationValues,
  niveauLabelLabels,
  niveauLabelValues,
  pcaetObligationPublicLabels,
  pcaetStatutPublicLabels,
  pcaetStatutPublicValues,
  referentielLabelLabels,
  referentielLabelValues,
  VueNationaleModeEnum,
  type CollectivitePcaetObligation,
  type NiveauLabel,
  type PcaetStatutPublic,
  type ReferentielLabel,
  type TypeCollectiviteActive,
  type VueNationaleMode,
} from '@tet/domain/demarches';
import { Field, Select } from '@tet/ui';
import classNames from 'classnames';
import { getTypeActiveLabel } from './vue-nationale-active.card';

export type VueNationaleFiltresValues = {
  statut: PcaetStatutPublic | null;
  obligation: CollectivitePcaetObligation | null;
  referentiel: ReferentielLabel | null;
  niveau: NiveauLabel | null;
  nature: TypeCollectiviteActive | null;
  region: string | null;
  departement: string | null;
};

type Props = {
  mode: VueNationaleMode;
  values: VueNationaleFiltresValues;
  types: TypeCollectiviteActive[];
  regions: string[];
  departements: string[];
  onChange: (values: Partial<VueNationaleFiltresValues>) => void;
};

const TOUS = '__tous__';

const renderValeur = ({ label }: { label: string }) => (
  <span className="my-auto text-sm text-grey-9 line-clamp-1">{label}</span>
);

type FiltreProps<T extends string> = {
  titre: string;
  tous: string;
  options: readonly T[];
  libelle?: (value: T) => string;
  value: T | null;
  onChange: (value: T | null) => void;
};

const Filtre = <T extends string>({
  titre,
  tous,
  options,
  libelle = (value) => value,
  value,
  onChange,
}: FiltreProps<T>) => (
  <Field title={titre} small>
    <Select
      options={[
        { value: TOUS, label: tous },
        ...options.map((option) => ({ value: option, label: libelle(option) })),
      ]}
      values={value ?? TOUS}
      onChange={(choix) =>
        onChange(choix === undefined || choix === TOUS ? null : (choix as T))
      }
      custom={{ renderValueItem: renderValeur }}
      small
    />
  </Field>
);

export const VueNationaleFiltres = ({
  mode,
  values,
  types,
  regions,
  departements,
  onChange,
}: Props) => (
  <div
    className={classNames('grid grid-cols-1 sm:grid-cols-2 gap-4', {
      'lg:grid-cols-5': mode !== VueNationaleModeEnum.ACTIVES,
      'lg:grid-cols-3': mode === VueNationaleModeEnum.ACTIVES,
    })}
  >
    {mode === VueNationaleModeEnum.PCAET && (
      <>
        <Filtre
          titre="Statut"
          tous="Tous les statuts"
          options={pcaetStatutPublicValues}
          libelle={(statut) => pcaetStatutPublicLabels[statut]}
          value={values.statut}
          onChange={(statut) => onChange({ statut })}
        />
        <Filtre
          titre="Obligation"
          tous="Toutes"
          options={collectivitePcaetObligationValues}
          libelle={(obligation) => pcaetObligationPublicLabels[obligation]}
          value={values.obligation}
          onChange={(obligation) => onChange({ obligation })}
        />
      </>
    )}
    {mode === VueNationaleModeEnum.LABELS && (
      <>
        <Filtre
          titre="Référentiel"
          tous="Tous les référentiels"
          options={referentielLabelValues}
          libelle={(referentiel) => referentielLabelLabels[referentiel]}
          value={values.referentiel}
          onChange={(referentiel) => onChange({ referentiel })}
        />
        <Filtre
          titre="Niveau de labellisation"
          tous="Tous les niveaux"
          options={niveauLabelValues}
          libelle={(niveau) => niveauLabelLabels[niveau]}
          value={values.niveau}
          onChange={(niveau) => onChange({ niveau })}
        />
      </>
    )}
    <Filtre
      titre="Type de collectivité"
      tous="Tous les types"
      options={types}
      libelle={getTypeActiveLabel}
      value={values.nature}
      onChange={(nature) => onChange({ nature })}
    />
    <Filtre
      titre="Région"
      tous="Toutes les régions"
      options={regions}
      value={values.region}
      onChange={(region) => onChange({ region, departement: null })}
    />
    <Filtre
      titre="Département"
      tous="Tous les départements"
      options={departements}
      value={values.departement}
      onChange={(departement) => onChange({ departement })}
    />
  </div>
);
