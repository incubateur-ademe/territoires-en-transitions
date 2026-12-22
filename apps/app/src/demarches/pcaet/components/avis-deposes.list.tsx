'use client';

import { RiDownloadLine } from '@remixicon/react';
import { appLabels } from '@/app/labels/catalog';
import {
  useDownloadAvisPieces,
  useDownloadAvisRapport,
} from '../data/use-download-demarche-document';
import { getTextFormattedDate } from '@/app/utils/formatUtils';
import type { PcaetAvisAuTitreDe } from '@tet/domain/demarches';
import { Button, cn, Event, useEventTracker } from '@tet/ui';
import { usePathname } from 'next/navigation';

/**
 * Un avis, tel que cette liste a besoin de le connaître.
 *
 * Volontairement détaché des deux routes qui l'alimentent : l'instructeur lit
 * ses avis par le dossier d'instruction et voit ses propres brouillons, la
 * collectivité déposante les lit par `listAvisRecus` et n'en voit que les
 * validés. Chaque appelant projette vers cette forme.
 */
export type AvisAffiche = {
  id: string;
  demandeAvisId: number;
  auTitreDe: PcaetAvisAuTitreDe;
  /** Au-delà d'une, les pièces se téléchargent ensemble dans une archive. */
  nombrePieces: number;
  /** Date de validation ; nulle tant que l'avis est un brouillon. */
  valideLe: string | null;
  /** Date de dépôt, qui datera le brouillon faute de validation. */
  deposeLe: string;
};

/**
 * Les avis rendus sur le dossier, avec leur rapport au téléchargement.
 *
 * Sert les deux côtés du circuit : l'instructeur, qui voit d'entrée ce qu'il a
 * déjà rendu, et la collectivité, qui découvre ici ce qu'on lui a répondu.
 */
export const AvisDeposesList = ({
  demandeAvisId,
  avis,
  titre,
  className,
}: {
  /**
   * Demande d'avis par défaut pour le téléchargement. Chaque avis porte la
   * sienne : cette valeur ne sert que d'appui pour les appelants qui n'en ont
   * qu'une, elle n'est jamais préférée à celle de l'avis.
   */
  demandeAvisId?: number;
  avis: AvisAffiche[];
  /**
   * Intitulé de la section, quand le contexte ne le donne pas déjà. Optionnel :
   * l'étape aval de la collectivité présente la liste sous son propre titre.
   */
  titre?: string;
  className?: string;
}) => {
  if (avis.length === 0) {
    return null;
  }

  return (
    <section
      className={cn('flex flex-col gap-2', className)}
      data-test="demarches.pcaet.avis-deposes"
    >
      {titre && (
        <h3 className="m-0 text-sm font-bold text-primary-9">{titre}</h3>
      )}

      {avis.map((unAvis) => {
        const titre =
          appLabels.demarchePcaetAvisAuTitreDeLabels[unAvis.auTitreDe];

        return (
          <div
            key={unAvis.id}
            data-test={`demarches.pcaet.avis-${unAvis.auTitreDe}`}
            className="flex items-start gap-3 rounded-lg border border-grey-3 bg-grey-1 p-3 text-sm"
          >
            <div className="flex min-w-0 flex-1 flex-col gap-1">
              <span className="font-medium text-primary-9">{titre}</span>
              <span className="text-grey-7">
                {unAvis.valideLe
                  ? appLabels.instructionDossierAvisRenduLe({
                      date: getTextFormattedDate({ date: unAvis.valideLe }),
                    })
                  : appLabels.instructionDossierAvisBrouillonDepuis({
                      date: getTextFormattedDate({ date: unAvis.deposeLe }),
                    })}
              </span>
            </div>

            {/* Un brouillon peut n'avoir aucune pièce : le bouton n'apparaît
                que s'il y a un rapport à télécharger. */}
            {unAvis.nombrePieces > 0 && (
              <TelechargerAvisButton
                avis={{
                  demandeAvisId: unAvis.demandeAvisId ?? demandeAvisId,
                  avisId: unAvis.id,
                }}
                nombrePieces={unAvis.nombrePieces}
                auTitreDe={unAvis.auTitreDe}
                titre={titre}
              />
            )}
          </div>
        );
      })}
    </section>
  );
};

/** Un seul bouton par avis : sa pièce, ou l'archive de toutes ses pièces. */
const TelechargerAvisButton = ({
  avis,
  nombrePieces,
  auTitreDe,
  titre,
}: {
  avis: { demandeAvisId: number; avisId: string };
  nombrePieces: number;
  auTitreDe: PcaetAvisAuTitreDe;
  titre: string;
}) => {
  const { mutate: downloadAvisRapport } = useDownloadAvisRapport();
  const archiveDownload = useDownloadAvisPieces(avis);
  const tracker = useEventTracker();
  // La liste sert aux deux côtés : la route dit qui télécharge.
  const isInstruction = usePathname().includes('/instruction/');

  return (
    <Button
      variant="outlined"
      size="xs"
      icon={<RiDownloadLine />}
      className="shrink-0"
      disabled={archiveDownload.status === 'downloading'}
      dataTest={`demarches.pcaet.avis-telecharger-${auTitreDe}`}
      aria-label={appLabels.instructionDossierAvisTelechargerAria({ titre })}
      onClick={() => {
        tracker(Event.demarches.pcaet.avisTelecharge, {
          acteur: isInstruction ? 'instructeur' : 'collectivite',
          auTitreDe,
          nbPieces: nombrePieces,
          format: nombrePieces === 1 ? 'piece' : 'archive',
          demandeAvisId: avis.demandeAvisId,
        });
        if (nombrePieces === 1) {
          downloadAvisRapport(avis);
        } else if (archiveDownload.status === 'idle') {
          archiveDownload.download();
        }
      }}
    >
      {appLabels.instructionDossierAvisTelecharger}
    </Button>
  );
};
