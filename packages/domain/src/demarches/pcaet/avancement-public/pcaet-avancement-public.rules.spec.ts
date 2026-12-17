import { describe, expect, it } from 'vitest';
import { collectiviteTypeEnum } from '../../../collectivites';
import { DGEC_SIREN } from '../pcaet-referent.rules';
import {
  estServiceAvancementPublic,
  getDateAvancement,
  toAvancementPublic,
} from './pcaet-avancement-public.rules';
import { PcaetAvancementStatusEnum } from './pcaet-avancement-public.schema';

describe('toAvancementPublic', () => {
  it('en élaboration : aucune date gardée', () => {
    expect(
      toAvancementPublic({
        status: PcaetAvancementStatusEnum.EN_ELABORATION,
        date: '2026-01-15',
      })
    ).toEqual({
      status: PcaetAvancementStatusEnum.EN_ELABORATION,
      transmittedAt: null,
      adoptedAt: null,
    });
  });

  it('transmis pour avis : date de transmission obligatoire', () => {
    expect(
      toAvancementPublic({
        status: PcaetAvancementStatusEnum.TRANSMIS_POUR_AVIS,
        date: null,
      })
    ).toBeNull();
    expect(
      toAvancementPublic({
        status: PcaetAvancementStatusEnum.TRANSMIS_POUR_AVIS,
        date: '2026-06-02',
      })
    ).toEqual({
      status: PcaetAvancementStatusEnum.TRANSMIS_POUR_AVIS,
      transmittedAt: '2026-06-02',
      adoptedAt: null,
    });
  });

  it('adopté : date d’adoption obligatoire', () => {
    expect(
      toAvancementPublic({
        status: PcaetAvancementStatusEnum.ADOPTE,
        date: null,
      })
    ).toBeNull();
    const avancement = toAvancementPublic({
      status: PcaetAvancementStatusEnum.ADOPTE,
      date: '2017-10-12',
    });
    expect(avancement?.adoptedAt).toBe('2017-10-12');
    expect(avancement && getDateAvancement(avancement)).toBe('2017-10-12');
  });
});

describe('estServiceAvancementPublic', () => {
  it('DGEC et DREAL seulement', () => {
    expect(
      estServiceAvancementPublic({
        type: collectiviteTypeEnum.SERVICE_NATIONAL,
        siren: DGEC_SIREN,
      })
    ).toBe(true);
    expect(
      estServiceAvancementPublic({
        type: collectiviteTypeEnum.DREAL,
        siren: null,
      })
    ).toBe(true);
    expect(
      estServiceAvancementPublic({
        type: collectiviteTypeEnum.SERVICE_NATIONAL,
        siren: '000000000',
      })
    ).toBe(false);
    expect(
      estServiceAvancementPublic({
        type: collectiviteTypeEnum.DDT,
        siren: null,
      })
    ).toBe(false);
  });
});
