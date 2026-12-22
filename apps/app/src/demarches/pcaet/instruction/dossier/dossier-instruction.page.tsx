'use client';

import { RiListCheck } from '@remixicon/react';
import {
  makeDemarcheInstructionUrl,
  makeDossierInstructionUrl,
} from '@/app/app/paths';
import { appLabels } from '@/app/labels/catalog';
import SpinnerLoader from '@/app/ui/shared/SpinnerLoader';
import { ErrorCard } from '@/app/utils/error/error.card';
import {
  isDemarchePcaetEnCours,
  PcaetInstructionPartieEnum,
  pcaetInstructionPartieValues,
  type PcaetInstructionPartie,
} from '@tet/domain/demarches';
import { useTrackDemarcheView } from '@/app/demarches/use-demarche-tracker';
import { Button, cn, Event } from '@tet/ui';
import { listDiagnosticTabs } from '../../diagnostic/diagnostic.tabs.utils';
import { usePcaetDiagnosticTabQueryState } from '../../diagnostic/use-pcaet-diagnostic-tab-query-state';
import type { DossierInstructionRef } from '../dossier-instruction-ref';
import { useDiagnosticInstruction } from './data/use-diagnostic-instruction';
import { useDossierInstruction } from './data/use-dossier-instruction';
import { DossierInstructionHeader } from './dossier.header';
import { EtapeDiagnosticSection } from './etape-diagnostic.section';
import { EtapeDocumentsSection } from './etape-documents.section';
import { EtapePlanSection } from './etape-plan.section';
import { EtapesInstructionNav } from './etapes-instruction.nav';
import type { EtapeInstruction } from './etapes-instruction.side-panel-content';
import { FinaliserInstructionButton } from './finaliser-instruction.button';
import { useEtapeInstructionQueryState } from './use-etape-instruction-query-state';
import { useEtapesInstructionSidePanel } from './use-etapes-instruction-side-panel';

const ETAPE_LABELS: Record<PcaetInstructionPartie, string> = {
  documents: appLabels.instructionDossierEtapeDocuments,
  diagnostic: appLabels.instructionDossierEtapeDiagnostic,
  plan: appLabels.instructionDossierEtapePlan,
};

const ETAPE_DESCRIPTIONS: Record<PcaetInstructionPartie, string> = {
  documents: appLabels.instructionDossierEtapeDocumentsDescription,
  diagnostic: appLabels.instructionDossierEtapeDiagnosticDescription,
  plan: appLabels.instructionDossierEtapePlanDescription,
};

export const DossierInstructionPage = ({
  collectiviteInstruiteId,
  dossierRef,
}: {
  /** Prise dans l'URL : le store est en retard d'un rendu à l'arrivée. */
  collectiviteInstruiteId: number;
  /** Ce que l'URL désigne : une saisine, ou la démarche d'un dépôt en élaboration. */
  dossierRef: DossierInstructionRef;
}) => {
  const { dossier, isLoading, isError, refetch } =
    useDossierInstruction(dossierRef);
  const [etape, setEtape] = useEtapeInstructionQueryState();
  // Même requête que l'étape Diagnostic : la barre d'étapes en lit les volets.
  const { diagnostic } = useDiagnosticInstruction(dossierRef);
  const [topicParam] = usePcaetDiagnosticTabQueryState();

  const trackingSubject = dossier && {
    id: dossier.demarcheId,
    status: dossier.status,
    isScotAec: dossier.isScotAec,
  };
  const trackingProperties = dossier && {
    etatSaisine: dossier.etat,
    parSaisine: dossier.demandeAvisId !== null,
    peutDeposerAvis: dossier.titresDeposables.length > 0,
  };
  useTrackDemarcheView(Event.demarches.pcaet.instructionDossierVu, {
    subject: trackingSubject,
    acteur: 'instructeur',
    key: String(dossier?.demarcheId),
    enabled: !!dossier,
    properties: trackingProperties,
  });
  useTrackDemarcheView(Event.demarches.pcaet.instructionEtapeVue, {
    subject: trackingSubject,
    acteur: 'instructeur',
    key: `${dossier?.demarcheId}:${etape}`,
    enabled: !!dossier,
    properties: { ...trackingProperties, etape },
  });

  const etapes: EtapeInstruction[] = pcaetInstructionPartieValues.map(
    (key) => ({
      key,
      label: ETAPE_LABELS[key],
      description: ETAPE_DESCRIPTIONS[key],
    })
  );

  // Le panneau ne survit qu'à l'URL du dossier ouvert : celle de sa saisine,
  // ou celle de sa démarche tant qu'il n'a saisi personne.
  const dossierPath =
    'demandeAvisId' in dossierRef
      ? makeDossierInstructionUrl({
          collectiviteInstruiteId,
          demandeAvisId: dossierRef.demandeAvisId,
        })
      : makeDemarcheInstructionUrl({
          collectiviteInstruiteId,
          demarcheId: dossierRef.demarcheId,
        });

  const { isOpen, toggle } = useEtapesInstructionSidePanel(
    {
      etapes,
      activeEtape: etape,
      onSelect: setEtape,
      demandeAvisId: dossier?.demandeAvisId ?? undefined,
      // Sans saisine, le dossier n'a pas été transmis : il se lit en
      // élaboration, et le panneau doit le dire.
      enElaboration: dossier !== undefined && dossier.demandeAvisId === null,
      // Projection vers la forme de la liste : l'instructeur voit aussi ses
      // brouillons, d'où `valideLe` nullable.
      //
      // Les avis des autres destinataires suivent les siens, comme dans l'étape
      // aval de la collectivité : une DDT ou une DR ADEME n'en dépose aucun mais
      // suit l'instruction. Le titre de l'avis dit déjà qui l'a rendu — préfet
      // de région pour la DREAL, président de région pour le conseil régional.
      //
      // La finalisation, elle, continue de ne lire que `dossier.avis` : les
      // titres qui restent à rendre ne dépendent que de cette demande.
      avis: [
        ...(dossier?.avis ?? []),
        ...(dossier?.avisAutresDestinataires ?? []),
      ].map((unAvis) => ({
        id: unAvis.id,
        demandeAvisId: unAvis.demandeAvisId,
        auTitreDe: unAvis.auTitreDe,
        nombrePieces: unAvis.fichierRefs.length,
        valideLe: unAvis.valideLe,
        deposeLe: unAvis.deposeLe,
      })),
      footer: dossier ? <FinaliserInstructionButton dossier={dossier} /> : null,
    },
    { dossierPath }
  );

  if (isLoading) {
    return (
      <div className="flex grow items-center justify-center">
        <SpinnerLoader />
      </div>
    );
  }

  if (isError || !dossier) {
    return (
      <ErrorCard
        title={appLabels.uneErreurEstSurvenue}
        retry={() => refetch()}
      />
    );
  }

  return (
    <div
      data-test="demarches.pcaet.instruction.dossier"
      className="flex flex-col gap-6 pb-12"
    >
      {/* Le retour vers la liste est porté par la bannière de contexte, en tête
          de page : elle reste là quelle que soit la navigation, un second lien
          ici ne ferait que du bruit. */}
      <div className="flex flex-col gap-2">
        <DossierInstructionHeader
          dossier={dossier}
          action={
            <Button
              variant="grey"
              size="xs"
              icon={<RiListCheck />}
              onClick={toggle}
              aria-pressed={isOpen}
              data-test="demarches.pcaet.instruction.etapes-panneau-bouton"
              className={cn(
                isOpen
                  ? 'bg-primary-9 hover:!bg-primary-9 text-white hover:!text-white'
                  : 'text-grey-8 border-grey-4'
              )}
            >
              {appLabels.instructionDossierPanneauBouton}
            </Button>
          }
        />
      </div>

      {etape === PcaetInstructionPartieEnum.DOCUMENTS && (
        <EtapeDocumentsSection
          dossierRef={dossierRef}
          documents={dossier.documents}
        />
      )}
      {etape === PcaetInstructionPartieEnum.DIAGNOSTIC && (
        <EtapeDiagnosticSection
          dossierRef={dossierRef}
          demarcheId={dossier.demarcheId}
          showCompletion={isDemarchePcaetEnCours(dossier.status)}
        />
      )}
      {etape === PcaetInstructionPartieEnum.PLAN && (
        <EtapePlanSection
          dossierRef={dossierRef}
          plans={dossier.plans}
          collectiviteId={dossier.collectivite.id}
        />
      )}

      <EtapesInstructionNav
        dossierPath={dossierPath}
        etape={etape}
        topicCodes={
          diagnostic
            ? listDiagnosticTabs(diagnostic).map(({ code }) => code)
            : []
        }
        currentTopicCode={topicParam}
      />
    </div>
  );
};
