'use client';

import {
  RiAwardLine,
  RiCalendarEventLine,
  RiCheckLine,
  RiCommunityLine,
  RiSendPlaneLine,
  RiTimeLine,
  RiUserLine,
} from '@remixicon/react';
import { DateModificationItem } from '@/app/demarches/pcaet/components/header/date-modification-item';
import { DepotDateItem } from '@/app/demarches/pcaet/components/header/depot-date-item';
import { appLabels } from '@/app/labels/catalog';
import {
  demandeAvisEtatLabel,
  DEMANDE_AVIS_ETAT_VARIANTS,
  statutInstructionLabel,
  STATUT_INSTRUCTION_VARIANTS,
} from '../instruction.constants';
import {
  MetadataItem,
  MetadataLine,
  MetadataSeparator,
} from '@/app/ui/metadata-line';
import { getTextFormattedDate } from '@/app/utils/formatUtils';
import type { RouterOutput } from '@tet/api';
import {
  DemarchePcaetStatusEnum,
  PcaetDemandeAvisEtatEnum,
  PcaetStatutInstructionEnum,
  type PcaetStatutInstruction,
} from '@tet/domain/demarches';
import { Badge, cn, PageHeader } from '@tet/ui';
import { ReactNode, useState } from 'react';
import { getEcheanceAvis } from '../../../echeance-avis';
import {
  ECHEANCE_AVIS_COULEURS,
  EcheanceAvisInfo,
  EcheanceAvisMention,
} from '../../../echeance-avis.view';

type Dossier = RouterOutput['demarches']['pcaet']['getDossierInstruction'];

const getStatutDeLaListe = ({
  etat,
  status,
}: Pick<Dossier, 'etat' | 'status'>): PcaetStatutInstruction | null => {
  if (status === DemarchePcaetStatusEnum.PUBLIE) {
    return PcaetStatutInstructionEnum.ADOPTE;
  }
  if (status === DemarchePcaetStatusEnum.ARCHIVE) {
    return PcaetStatutInstructionEnum.ARCHIVE;
  }
  if (etat === null) {
    return PcaetStatutInstructionEnum.EN_ELABORATION;
  }
  return null;
};

export const DossierInstructionHeader = ({
  dossier,
  action,
}: {
  dossier: Dossier;
  action: ReactNode;
}) => {
  const [nowMs] = useState(() => Date.now());
  const statutDeLaListe = getStatutDeLaListe(dossier);
  const echeance =
    dossier.avisDeadlineAt && dossier.transmittedAt
      ? getEcheanceAvis({
          transmittedAt: dossier.transmittedAt,
          avisDeadlineAt: dossier.avisDeadlineAt,
          avisAttendu:
            dossier.titresDeposables.length > 0 &&
            (dossier.etat === PcaetDemandeAvisEtatEnum.A_TRAITER ||
              dossier.etat === PcaetDemandeAvisEtatEnum.BROUILLON_EN_COURS),
          nowMs,
        })
      : null;

  return (
    <PageHeader>
      <PageHeader.Title>{dossier.titre}</PageHeader.Title>
      <PageHeader.Actions>{action}</PageHeader.Actions>
      <PageHeader.Metadata>
        <MetadataLine>
          <MetadataItem
            icon={<RiCommunityLine />}
            label={appLabels.instructionDossierMetaCollectivite}
            value={dossier.collectivite.nom}
          />
          {dossier.launchedAt && (
            <MetadataItem
              icon={<RiCalendarEventLine />}
              label={appLabels.demarcheHeaderDateLancement}
              value={getTextFormattedDate({ date: dossier.launchedAt })}
            />
          )}
          <DepotDateItem dateCreation={dossier.createdAt} />
          <DateModificationItem dateModification={dossier.modifiedAt} />
          {dossier.pilotes.length > 0 && (
            <MetadataItem
              icon={<RiUserLine />}
              label={
                dossier.pilotes.length > 1
                  ? appLabels.demarcheHeaderPilotePluriel
                  : appLabels.demarcheHeaderPiloteSingulier
              }
              value={dossier.pilotes.join(', ')}
            />
          )}
          {dossier.transmittedAt && (
            <MetadataItem
              icon={<RiSendPlaneLine />}
              label={appLabels.instructionDossierMetaTransmis}
              value={getTextFormattedDate({ date: dossier.transmittedAt })}
            />
          )}
          {/* L'échéance ne renseigne plus rien sur un dossier instruit : c'est
              la date de l'avis rendu qui prend sa place. */}
          {dossier.instruitLe ? (
            <MetadataItem
              icon={<RiCheckLine />}
              label={appLabels.instructionDossierMetaInstruitLe}
              hideSeparator={!dossier.adoptedAt}
              value={getTextFormattedDate({ date: dossier.instruitLe })}
            />
          ) : (
            echeance && (
              <MetadataItem
                icon={<RiTimeLine />}
                label={appLabels.instructionDossierMetaEcheance}
                hideSeparator={!dossier.adoptedAt}
                tooltip={<EcheanceAvisInfo echeance={echeance} />}
                value={
                  <span>
                    <span
                      className={cn(
                        'whitespace-nowrap',
                        ECHEANCE_AVIS_COULEURS[echeance.phase]
                      )}
                    >
                      {getTextFormattedDate({
                        date: echeance.date.toISOString(),
                      })}
                    </span>
                    <EcheanceAvisMention
                      echeance={echeance}
                      className="ml-2 font-normal"
                    />
                  </span>
                }
              />
            )
          )}
          {dossier.adoptedAt && (
            <MetadataItem
              icon={<RiAwardLine />}
              label={appLabels.demarcheConsultationAdopteLe}
              hideSeparator
              value={getTextFormattedDate({ date: dossier.adoptedAt })}
            />
          )}
          {dossier.isScotAec ? (
            <>
              <MetadataSeparator />
              <Badge
                title={appLabels.demarcheScotAecBadge}
                variant="info"
                size="sm"
                uppercase={false}
              />
            </>
          ) : null}
          <MetadataSeparator />
          {statutDeLaListe !== null ? (
            // Dépôt en élaboration, adopté ou archivé : c'est le statut de la
            // liste qui le dit, le même badge qu'y porte la ligne.
            <Badge
              title={statutInstructionLabel(statutDeLaListe, {
                deposeAvis: dossier.titresDeposables.length > 0,
              })}
              variant={STATUT_INSTRUCTION_VARIANTS[statutDeLaListe]}
              size="sm"
            />
          ) : (
            dossier.etat !== null && (
              <Badge
                title={demandeAvisEtatLabel(dossier.etat, {
                  // Aucun titre à déposer : le dossier se suit, il ne s'instruit pas.
                  deposeAvis: dossier.titresDeposables.length > 0,
                })}
                variant={DEMANDE_AVIS_ETAT_VARIANTS[dossier.etat]}
                size="sm"
              />
            )
          )}
        </MetadataLine>
      </PageHeader.Metadata>
    </PageHeader>
  );
};
