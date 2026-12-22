'use client';

import { RiArrowRightLine } from '@remixicon/react';
import { appLabels } from '@/app/labels/catalog';
import type { DemarcheType } from '@tet/domain/demarches';
import {
  DEMARCHE_PCAET_VALIDITE_ANS,
  getDateCivileFrance,
} from '@tet/domain/demarches';
import { Field, Input, Modal, ModalFooterOKCancel } from '@tet/ui';
import { useState } from 'react';

type Props = {
  demarcheType: DemarcheType;
  /** Rend la promesse de la transition : la modale attend sa réponse. */
  onConfirm: (dateAdoption: string) => Promise<unknown>;
  onClose: () => void;
};

const DATE_ADOPTION_FIELD_ID = 'demarche-publier-date-adoption';

/**
 * Jour courant au format du champ date (AAAA-MM-JJ), **calendrier de Paris**.
 *
 * Le même que celui dont le serveur se sert pour refuser une adoption future :
 * lire le fuseau du navigateur ferait diverger la borne affichée de la borne
 * appliquée, et un agent en outre-mer verrait un `max` que la mutation refuse.
 */
const aujourdhui = (): string => getDateCivileFrance(new Date());

/**
 * Confirmation de la validation du dépôt final.
 *
 * Publier vaut adopter, et l'acte est sans retour : la modale dit ce qu'il
 * déclenche, et recueille la seule information que le dossier n'a pas encore —
 * la date de la délibération d'adoption, celle qui fait courir la validité.
 *
 * La transition fige les classeurs du dossier et peut prendre quelques
 * secondes : la modale reste ouverte, bouton en chargement, jusqu'à la
 * réponse. En échec, elle reste ouverte pour réessayer (le message d'erreur
 * vient du toast global des mutations).
 */
export const PublierDepotFinalModal = ({
  demarcheType,
  onConfirm,
  onClose,
}: Props) => {
  const [dateAdoption, setDateAdoption] = useState('');
  const [erreur, setErreur] = useState<string | null>(null);
  const [isPending, setIsPending] = useState(false);
  const typeLabels = { type: appLabels.demarcheTypeLabels[demarcheType] };

  // Une délibération déjà prise : une date future décrirait une adoption qui
  // n'a pas eu lieu.
  const valider = (): string | null => {
    if (!dateAdoption) {
      return appLabels.demarchePublierDateAdoptionRequise;
    }
    if (dateAdoption > aujourdhui()) {
      return appLabels.demarchePublierDateAdoptionFuture;
    }
    return null;
  };

  return (
    <Modal
      size="md"
      openState={{
        isOpen: true,
        setIsOpen: (isOpen) => {
          if (!isOpen && !isPending) onClose();
        },
      }}
      title={appLabels.demarchePublierConfirmationTitre}
      dataTest="demarches.publier-confirmation-modal"
      render={() => (
        <div className="flex flex-col gap-4">
          <p className="m-0">
            {appLabels.demarchePublierConfirmationProcessus(typeLabels)}
          </p>
          <Field
            title={appLabels.demarchePublierDateAdoption}
            htmlFor={DATE_ADOPTION_FIELD_ID}
            state={erreur ? 'error' : 'default'}
            message={
              erreur ??
              appLabels.demarchePublierDateAdoptionAide({
                ...typeLabels,
                ans: DEMARCHE_PCAET_VALIDITE_ANS,
              })
            }
          >
            <Input
              id={DATE_ADOPTION_FIELD_ID}
              type="date"
              min="1900-01-01"
              max={aujourdhui()}
              aria-required="true"
              value={dateAdoption}
              onChange={(event) => {
                setDateAdoption(event.target.value);
                setErreur(null);
              }}
              state={erreur ? 'error' : 'default'}
              data-test="demarches.publier-date-adoption"
            />
          </Field>
        </div>
      )}
      renderFooter={({ close }) => (
        <ModalFooterOKCancel
          btnCancelProps={{ onClick: close, disabled: isPending }}
          btnOKProps={{
            children: appLabels.demarchePublierConfirmer,
            icon: <RiArrowRightLine />,
            iconPosition: 'right',
            loading: isPending,
            disabled: !dateAdoption || isPending,
            onClick: async () => {
              const message = valider();
              if (message) {
                setErreur(message);
                return;
              }
              setIsPending(true);
              try {
                await onConfirm(dateAdoption);
              } catch {
                setIsPending(false);
                return;
              }
              onClose();
            },
          }}
        />
      )}
    />
  );
};
