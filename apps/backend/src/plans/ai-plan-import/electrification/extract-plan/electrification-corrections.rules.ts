import {
  answersEveryCorrection,
  CorrectionsChoice,
} from '../../models/document-corrections';
import { ElectrificationExtractionCheckpoint } from './electrification-extraction-checkpoint.schema';
import { ElectrificationExtractionErrors as Errors } from './electrification-extraction.errors';

/** Applique uniquement des réponses à des champs suspendus. Le brouillon sera
 * revalidé et résolu contre la même version du catalogue avant toute écriture. */
export class ElectrificationCorrectionsRules {
  /** Chaque option affichée doit permettre de terminer toutes les autres lignes,
   * en tenant compte des codes déjà reconnus ailleurs dans le document. */
  static restrictSelections(
    review: NonNullable<ElectrificationExtractionCheckpoint['review']>,
    engagements: ElectrificationExtractionCheckpoint['response']['engagements']
  ): boolean {
    const assigned = new Set(engagements.map(({ code }) => code));
    const selections = review.items.filter((item) => item.kind === 'selection');
    // Chercher une affectation distincte en réservant le choix à vérifier.
    const possible = (fixed: (typeof selections)[number], reserved: string) => {
      const owners = new Map<string, typeof fixed>();
      const assign = (item: typeof fixed, visited: Set<string>): boolean => {
        for (const { value } of item.options) {
          if (value === reserved || assigned.has(value) || visited.has(value))
            continue;
          visited.add(value);
          const owner = owners.get(value);
          if (!owner || assign(owner, visited)) {
            owners.set(value, item);
            return true;
          }
        }
        return false;
      };
      return selections.every(
        (item) => item === fixed || assign(item, new Set())
      );
    };
    for (const item of selections) {
      item.options = item.options.filter(
        ({ value }) => !assigned.has(value) && possible(item, value)
      );
      if (!item.options.length) return false;
    }
    review.candidates = review.candidates.filter((candidate) =>
      selections.some(
        (item) =>
          item.id === candidate.source &&
          item.options.some((option) => option.value === candidate.code)
      )
    );
    return true;
  }

  static apply(
    checkpoint: ElectrificationExtractionCheckpoint,
    choice: CorrectionsChoice
  ): boolean {
    const { review, response, warnings } = checkpoint;
    if (!review || !answersEveryCorrection(review.items, choice)) return false;
    for (const answer of choice.answers) {
      const item = review.items.find((i) => i.id === answer.id);
      if (!item) return false;
      switch (answer.kind) {
        case 'dates': {
          const fiche = response.fiches.find((f) => f.source === answer.id);
          if (
            item.kind !== 'dates' ||
            !fiche ||
            fiche.champs.dateDebut ||
            fiche.champs.dateFin
          )
            return false;
          fiche.champs.dateDebut = answer.dates?.start ?? null;
          fiche.champs.dateFin = answer.dates?.end ?? null;
          warnings.push(
            Errors.valueIssue(
              answer.dates
                ? 'CORRECTED_ELECTRIFICATION_DATES'
                : 'DEFERRED_ELECTRIFICATION_DATES',
              {
                text: `${item.start} - ${item.end}`,
                location: item.label,
              }
            )
          );
          break;
        }
        case 'unit': {
          const indicator = response.fiches
            .flatMap((f) => f.indicateurs)
            .find((i) => i.source === answer.id);
          if (
            !indicator ||
            indicator.type !== 'quantitatif' ||
            indicator.unite ||
            indicator.reference.sourceId
          )
            return false;
          indicator.unite = answer.value;
          break;
        }
        case 'selection': {
          const candidate = review.candidates.find(
            (e) => e.source === answer.id && e.code === answer.value
          );
          if (
            !candidate ||
            response.engagements.some(
              (e) => e.code === candidate.code || e.source === answer.id
            )
          )
            return false;
          const {
            interpretation,
            warnings: targetWarnings,
            ...engagement
          } = candidate;
          response.engagements.push(engagement);
          if (interpretation) checkpoint.interpretations.push(interpretation);
          warnings.push(...targetWarnings);
          warnings.push(
            Errors.valueIssue('CONFIRMED_ELECTRIFICATION_ENGAGEMENT', {
              text: item.label,
              location: engagement.code,
            })
          );
          break;
        }
      }
    }
    delete checkpoint.review;
    return true;
  }
}
