import { createIssueFactory, ImportIssue } from '../../models/import-issue';
import { ElectrificationImportLocations as Locations } from '../electrification-import-locations';
import type { PreparedElectrificationIndicateur } from '../resolve-fiches/electrification-fiches.schema';

const messages = {
  INVALID_ELECTRIFICATION_PLAN_NAME: {
    kind: 'document-error',
    message: 'Le nom du plan est obligatoire.',
  },
  ELECTRIFICATION_IMPORT_NOT_ALLOWED: {
    kind: 'processing-error',
    message:
      "Les droits, l'éligibilité ou le type de plan ne permettent pas cet import.",
  },
  ELECTRIFICATION_REFERENCES_CHANGED: {
    kind: 'configuration-error',
    message:
      "Une définition d'indicateur a changé ou n'est plus disponible dans le catalogue. Aucune modification de votre document n'est attendue : relancez l'import et contactez le support TeT si l'erreur persiste.",
  },
  ELECTRIFICATION_PERSISTENCE_FAILED: {
    kind: 'processing-error',
    message:
      "Le plan n'a pas pu être enregistré. Aucune modification de cet import n'a été conservée.",
  },
  EXISTING_INDICATEUR_VALUE_PRESERVED: {
    kind: 'preserved-data',
    message:
      'Une valeur différente existe déjà pour cet indicateur et cette période ; elle a été conservée.',
  },
} as const satisfies Record<string, Pick<ImportIssue, 'kind' | 'message'>>;

export class ElectrificationPersistenceErrors {
  static issue = createIssueFactory(messages);

  static ambiguousPilote(titre: string, nom: string): ImportIssue {
    return {
      kind: 'warning',
      code: 'AMBIGUOUS_ELECTRIFICATION_PILOTE',
      location: Locations.entity('action', titre),
      message: `Plusieurs membres de la collectivité correspondent à "${nom}". Sélectionnez la personne pilote sur la fiche.`,
    };
  }

  static booleanObservation(
    observation: Extract<
      PreparedElectrificationIndicateur,
      { mode: 'sous-action' }
    >['observation'],
    location: string
  ): ImportIssue | null {
    const {
      resultat,
      anneeResultat,
      objectif,
      anneeObjectif,
      objectifComplementaire,
    } = observation;
    const observations = [
      { label: 'Résultat', value: resultat, year: anneeResultat },
      { label: 'Objectif', value: objectif, year: anneeObjectif },
      {
        label: 'Objectif',
        value: objectifComplementaire?.valeur,
        year: objectifComplementaire?.annee,
      },
    ]
      .filter(({ value }) => value != null)
      .map(
        ({ label, value, year }) =>
          `${label} : ${value ? 'Oui' : 'Non'} (${year}).`
      );
    return observations.length
      ? {
          kind: 'preserved-data',
          code: 'BOOLEAN_INDICATEUR_OBSERVATION',
          message: observations.join(' '),
          location,
        }
      : null;
  }
}
