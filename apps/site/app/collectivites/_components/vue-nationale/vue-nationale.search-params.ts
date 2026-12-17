import {
  collectivitePcaetObligationValues,
  niveauLabelValues,
  pcaetStatutPublicValues,
  referentielLabelValues,
  typeCollectiviteActiveValues,
  vueNationaleModeValues,
  vueNationaleTriValues,
} from '@tet/domain/demarches';
import { parseAsInteger, parseAsString, parseAsStringLiteral } from 'nuqs';

export const vueNationaleVues = ['liste', 'carte'] as const;

export const vueNationaleSearchParams = {
  mode: parseAsStringLiteral(vueNationaleModeValues).withDefault('pcaet'),
  vue: parseAsStringLiteral(vueNationaleVues).withDefault('liste'),
  recherche: parseAsString.withDefault(''),
  statut: parseAsStringLiteral(pcaetStatutPublicValues),
  obligation: parseAsStringLiteral(collectivitePcaetObligationValues),
  referentiel: parseAsStringLiteral(referentielLabelValues),
  niveau: parseAsStringLiteral(niveauLabelValues),
  nature: parseAsStringLiteral(typeCollectiviteActiveValues),
  region: parseAsString,
  departement: parseAsString,
  tri: parseAsStringLiteral(vueNationaleTriValues),
  page: parseAsInteger.withDefault(1),
  selection: parseAsString,
};

export const vueNationaleUrlKeys = {
  recherche: 'q',
  referentiel: 'ref',
  departement: 'dept',
  nature: 'type',
  page: 'p',
  selection: 'epci',
} as const;
