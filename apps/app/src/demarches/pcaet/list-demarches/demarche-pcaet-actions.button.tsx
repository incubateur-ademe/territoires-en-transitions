'use client';

import {
  RiArrowLeftRightLine,
  RiChatCheckLine,
  RiDeleteBinLine,
  RiThumbUpLine,
} from '@remixicon/react';
import { makeCollectiviteDemarchePcaetRootUrl } from '@/app/app/paths';
import { PublierDepotFinalModal } from '@/app/demarches/components/publier-depot-final.modal';
import { useDemarchePcaetTransitionOptions } from '@/app/demarches/pcaet/data/use-transition-options';
import { useDeleteDemarchePcaet } from '@/app/demarches/pcaet/data/use-delete-demarche-pcaet';
import {
  useReputerFavorableDemo,
  useSimulerAvisDemo,
} from '@/app/demarches/pcaet/demo/data/use-demo-mutations';
import {
  DEMARCHE_PCAET_OUVERTURE_ACTIONS,
  DEMARCHE_PCAET_TRANSITION_ACTIONS,
  type DemarchePcaetMenuTransition,
} from '@/app/demarches/pcaet/constants';
import {
  useDemarcheTracker,
  useTrackedModal,
} from '@/app/demarches/use-demarche-tracker';
import { appLabels } from '@/app/labels/catalog';
import { useSuperAdminMode } from '@/app/users/authorizations/super-admin-mode/super-admin-mode.provider';
import { RouterOutput, useTRPC } from '@tet/api';
import {
  canDeleteDemarchePcaet,
  DemarchePcaetStatusEnum,
  isDemarchePcaetSuppressionForcee,
} from '@tet/domain/demarches';
import { useMutation } from '@tanstack/react-query';
import {
  Alert,
  Button,
  MenuAction,
  Modal,
  Event,
  ModalFooterOKCancel,
  SplitButton,
} from '@tet/ui';
import { useState } from 'react';
import {
  CORRECTIONS_STATUT,
  CORRECTIONS_STATUT_TRANSITIONS,
  CorrigerStatutModal,
  type CorrectionStatut,
} from './corriger-statut.modal';

type Demarche = RouterOutput['demarches']['pcaet']['list'][number];

/**
 * Les actions d'une ligne : ouvrir le dossier à un clic, le reste derrière la
 * flèche. Sans action secondaire, il ne reste qu'un bouton simple — une flèche
 * qui n'ouvre rien serait trompeuse.
 */
export const DemarchePcaetActionsButton = ({
  demarche,
}: {
  demarche: Demarche;
}) => {
  const [isDeleteModalOpen, setIsDeleteModalOpen] = useState(false);
  // Publier depuis la liste engage autant que depuis le dossier : même
  // confirmation, et même saisie de la date d'adoption.
  const [isPublicationOuverte, setIsPublicationOuverte] = useState(false);
  const [correctionStatut, setCorrectionStatut] =
    useState<CorrectionStatut | null>(null);
  const { mutate: deleteDemarche } = useDeleteDemarchePcaet();
  const { isSuperAdminRoleEnabled } = useSuperAdminMode();
  const simulerAvis = useSimulerAvisDemo();
  const reputerFavorable = useReputerFavorableDemo();
  // Un super admin supprime à tout statut, mais la confirmation dit alors ce
  // qui part avec le dossier.
  const isSuppressionForcee = isDemarchePcaetSuppressionForcee(demarche);

  const trpc = useTRPC();
  const transitionOptions = useDemarchePcaetTransitionOptions();
  const publier = useMutation(
    trpc.demarches.pcaet.publier.mutationOptions(transitionOptions)
  );

  const ids = {
    collectiviteId: demarche.collectiviteId,
    demarcheId: demarche.id,
  };

  const track = useDemarcheTracker(demarche);
  const publierModale = useTrackedModal(
    Event.demarches.pcaet.publierModale,
    track,
    { origine: 'liste' }
  );

  /** L'entrée n'apparaît que si le serveur a armé la transition. */
  const transitionAction = (
    transition: DemarchePcaetMenuTransition,
    run: () => void
  ): MenuAction[] =>
    demarche.transitions[transition].enabled
      ? [{ ...DEMARCHE_PCAET_TRANSITION_ACTIONS[transition], onClick: run }]
      : [];

  // Mode démo : l'instruction se simule depuis la liste, sans instructeur.
  const demoInstructionActions: MenuAction[] =
    demarche.demo &&
    demarche.status === DemarchePcaetStatusEnum.TRANSMIS_POUR_AVIS
      ? [
          {
            label: appLabels.demarcheDemoSimulerAvis,
            icon: <RiChatCheckLine />,
            onClick: () => simulerAvis.mutate(ids),
          },
          {
            label: appLabels.demarcheDemoReputerFavorable,
            icon: <RiThumbUpLine />,
            onClick: () => reputerFavorable.mutate(ids),
          },
        ]
      : [];

  // `reachable` et non `enabled` : sur un dossier incomplet, l'entrée reste
  // visible et le serveur dit ce qui manque.
  const correctionStatutActions: MenuAction[] = isSuperAdminRoleEnabled
    ? CORRECTIONS_STATUT_TRANSITIONS.filter(
        (correction) => demarche.transitions[correction].reachable
      ).map((correction) => ({
        label: CORRECTIONS_STATUT[correction].label,
        icon: <RiArrowLeftRightLine />,
        onClick: () => setCorrectionStatut(correction),
      }))
    : [];

  const menuActions: MenuAction[] = [
    // Les guards sont évalués côté serveur : le menu ne fait que suivre.
    ...transitionAction('publier', () => {
      publierModale.onOpen();
      setIsPublicationOuverte(true);
    }),
    ...demoInstructionActions,
    ...correctionStatutActions,
    ...(canDeleteDemarchePcaet(demarche, {
      isSuperAdmin: isSuperAdminRoleEnabled,
    })
      ? [
          {
            label: appLabels.demarcheActionSupprimer,
            icon: <RiDeleteBinLine />,
            onClick: () => {
              track(Event.demarches.pcaet.listeAction, {
                action: 'supprimer',
                etat: 'ouverte',
              });
              setIsDeleteModalOpen(true);
            },
          },
        ]
      : []),
  ];

  const ouverture = DEMARCHE_PCAET_OUVERTURE_ACTIONS[demarche.status];
  const ouvertureProps = {
    href: makeCollectiviteDemarchePcaetRootUrl(ids),
    variant: 'outlined',
    size: 'xs',
    icon: ouverture.icon,
    children: ouverture.label,
  } as const;

  return (
    <>
      {menuActions.length > 0 ? (
        <SplitButton
          {...ouvertureProps}
          menuActions={menuActions}
          // « Passer en « Instruit hors plateforme » » tient sur une ligne
          menuClassName="max-w-none"
        />
      ) : (
        <Button {...ouvertureProps} />
      )}
      {isPublicationOuverte && (
        <PublierDepotFinalModal
          demarcheType={demarche.type}
          onConfirm={(dateAdoption) => {
            publierModale.onConfirm();
            return publier.mutateAsync({ ...ids, dateAdoption });
          }}
          onClose={() => {
            publierModale.onClose();
            setIsPublicationOuverte(false);
          }}
        />
      )}
      {correctionStatut && (
        <CorrigerStatutModal
          correction={correctionStatut}
          demarche={demarche}
          onClose={() => setCorrectionStatut(null)}
        />
      )}
      {isDeleteModalOpen && (
        <Modal
          size="sm"
          openState={{
            isOpen: isDeleteModalOpen,
            setIsOpen: setIsDeleteModalOpen,
          }}
          render={() => (
            <Alert
              title={appLabels.demarcheSupprimerModaleTitre}
              description={
                isSuppressionForcee ? (
                  <>
                    <p className="mb-2">
                      {appLabels.demarcheSupprimerModaleDescription({
                        titre: demarche.titre,
                      })}
                    </p>
                    <ul className="mb-0 list-disc pl-4">
                      {appLabels.demarcheSupprimerForceeModaleEffets.map(
                        (effet) => (
                          <li key={effet}>{effet}</li>
                        )
                      )}
                    </ul>
                  </>
                ) : (
                  appLabels.demarcheSupprimerModaleDescription({
                    titre: demarche.titre,
                  })
                )
              }
              state={isSuppressionForcee ? 'error' : 'warning'}
              className="mt-4 py-2"
            />
          )}
          renderFooter={({ close }) => (
            <ModalFooterOKCancel
              btnCancelProps={{ onClick: close }}
              btnOKProps={{
                children: appLabels.confirmer,
                onClick: () => {
                  track(Event.demarches.pcaet.listeAction, {
                    action: 'supprimer',
                    etat: 'confirmee',
                  });
                  deleteDemarche({
                    collectiviteId: demarche.collectiviteId,
                    demarcheId: demarche.id,
                  });
                  close();
                },
                variant: 'primary',
              }}
            />
          )}
        />
      )}
    </>
  );
};
