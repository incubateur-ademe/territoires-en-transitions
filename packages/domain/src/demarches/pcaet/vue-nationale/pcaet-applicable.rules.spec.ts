import { describe, expect, it } from 'vitest';
import {
  DemarchePcaetStatusEnum,
  type DemarchePcaetStatus,
} from '../demarche-pcaet-status.enum.schema';
import {
  getPcaetApplicable,
  type PcaetCandidat,
} from './pcaet-applicable.rules';

const brest = { id: 1, nom: 'Brest Métropole' };
const petr = { id: 2, nom: 'PETR du Pays de Brocéliande' };
const cc = { id: 3, nom: 'CC de Brocéliande' };

const pcaet = (
  id: number,
  porteur: PcaetCandidat['porteur'],
  adoptedAt: string | null,
  status: DemarchePcaetStatus = DemarchePcaetStatusEnum.PUBLIE
): PcaetCandidat => ({
  id,
  status,
  adoptedAt,
  publishedAt: adoptedAt ? `${adoptedAt}T10:00:00Z` : '2020-01-01T10:00:00Z',
  porteur,
});

describe('getPcaetApplicable', () => {
  it('sans PCAET : aucun', () => {
    expect(getPcaetApplicable({ propres: [], couvrants: [] })).toBeNull();
  });

  it('le PCAET adopté propre de la collectivité', () => {
    expect(
      getPcaetApplicable({
        propres: [pcaet(10, brest, '2025-12-03')],
        couvrants: [],
      })
    ).toMatchObject({ id: 10, couvrant: false, porteur: brest });
  });

  it.each([
    DemarchePcaetStatusEnum.EN_ELABORATION,
    DemarchePcaetStatusEnum.TRANSMIS_POUR_AVIS,
    DemarchePcaetStatusEnum.INSTRUIT,
    DemarchePcaetStatusEnum.INSTRUIT_HORS_PLATEFORME,
    DemarchePcaetStatusEnum.ARCHIVE,
  ])('un dépôt au statut %s n’est jamais applicable', (status) => {
    expect(
      getPcaetApplicable({
        propres: [pcaet(10, brest, '2025-12-03', status)],
        couvrants: [],
      })
    ).toBeNull();
  });

  it('un renouvellement en cours ne change pas le PCAET applicable', () => {
    expect(
      getPcaetApplicable({
        propres: [
          pcaet(10, brest, '2019-06-01'),
          pcaet(11, brest, null, DemarchePcaetStatusEnum.EN_ELABORATION),
        ],
        couvrants: [],
      })
    ).toMatchObject({ id: 10 });
  });

  it('un Supra plus récent l’emporte sur le PCAET propre', () => {
    expect(
      getPcaetApplicable({
        propres: [pcaet(20, cc, '2018-03-01')],
        couvrants: [pcaet(21, petr, '2024-05-15')],
      })
    ).toMatchObject({ id: 21, couvrant: true, porteur: petr });
  });

  it('un PCAET propre plus récent l’emporte sur le Supra', () => {
    expect(
      getPcaetApplicable({
        propres: [pcaet(20, cc, '2025-01-10')],
        couvrants: [pcaet(21, petr, '2024-05-15')],
      })
    ).toMatchObject({ id: 20, couvrant: false });
  });

  it('un PCAET sans date d’adoption passe après un PCAET daté', () => {
    expect(
      getPcaetApplicable({
        propres: [pcaet(20, cc, null)],
        couvrants: [pcaet(21, petr, '2016-01-01')],
      })
    ).toMatchObject({ id: 21 });
  });

  it('une commune prend le PCAET applicable de son EPCI', () => {
    expect(
      getPcaetApplicable({
        propres: [],
        couvrants: [],
        epciDeLaCommune: {
          propres: [pcaet(10, brest, '2025-12-03')],
          couvrants: [],
        },
      })
    ).toMatchObject({ id: 10, couvrant: true, porteur: brest });
  });

  it('une commune dont l’EPCI est couvert par un Supra plus récent prend celui du Supra', () => {
    expect(
      getPcaetApplicable({
        propres: [],
        couvrants: [],
        epciDeLaCommune: {
          propres: [pcaet(20, cc, '2018-03-01')],
          couvrants: [pcaet(21, petr, '2024-05-15')],
        },
      })
    ).toMatchObject({ id: 21, porteur: petr });
  });
});
