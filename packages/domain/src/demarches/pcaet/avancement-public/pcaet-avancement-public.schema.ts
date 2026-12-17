import * as z from 'zod/mini';

export const PcaetAvancementStatusEnum = {
  EN_ELABORATION: 'en_elaboration',
  TRANSMIS_POUR_AVIS: 'transmis_pour_avis',
  INSTRUIT: 'instruit',
  ADOPTE: 'adopte',
} as const;

export const pcaetAvancementStatusValues = [
  PcaetAvancementStatusEnum.EN_ELABORATION,
  PcaetAvancementStatusEnum.TRANSMIS_POUR_AVIS,
  PcaetAvancementStatusEnum.INSTRUIT,
  PcaetAvancementStatusEnum.ADOPTE,
] as const;

export const pcaetAvancementStatusSchema = z.enum(pcaetAvancementStatusValues);

export type PcaetAvancementStatus = z.infer<typeof pcaetAvancementStatusSchema>;

export const pcaetAvancementStatusLabels: Record<
  PcaetAvancementStatus,
  string
> = {
  en_elaboration: 'En élaboration',
  transmis_pour_avis: 'Transmis pour avis',
  instruit: 'Instruit',
  adopte: 'Adopté',
};

export type PcaetAvancementPublic = {
  status: PcaetAvancementStatus;
  transmittedAt: string | null;
  adoptedAt: string | null;
};
