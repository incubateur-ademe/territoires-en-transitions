'use client';

import { appLabels } from '@/app/labels/catalog';
import {
  getDateAvancement,
  getDateRequiseAvancement,
  type PcaetAvancementStatus,
} from '@tet/domain/demarches';
import { Button, TableCell, TableRow } from '@tet/ui';
import { useState } from 'react';
import { CartographieDateCell } from './cartographie-date.cell';
import { CartographieStatutDeclareCell } from './cartographie-statut-declare.cell';
import { formatJour, getLibelleStatutAffiche } from './cartographie.utils';
import { useDeleteAvancementPublic } from './data/use-delete-avancement-public';
import { CartographieLigne } from './data/use-list-cartographie-lignes';
import { useUpsertAvancementPublic } from './data/use-upsert-avancement-public';
import { HistoriqueAvancementPublicModal } from './historique-avancement-public.modal';

type Props = {
  collectiviteId: number;
  ligne: CartographieLigne;
  canMutate: boolean;
};

export const CartographieLigneRow = ({
  collectiviteId,
  ligne,
  canMutate,
}: Props) => {
  const { mutate: upsertAvancement } = useUpsertAvancementPublic();
  const { mutate: deleteAvancement } = useDeleteAvancementPublic();
  const [statutEnAttente, setStatutEnAttente] =
    useState<PcaetAvancementStatus | null>(null);
  const [isHistoriqueOpen, setIsHistoriqueOpen] = useState(false);

  const { avancement } = ligne;
  const status = statutEnAttente ?? avancement?.status ?? null;
  const dateRequise = status ? getDateRequiseAvancement(status) : null;
  const date =
    statutEnAttente || !avancement ? null : getDateAvancement(avancement);
  const cible = { collectiviteId, collectiviteCibleId: ligne.collectiviteId };

  const enregistrer = (nouveau: PcaetAvancementStatus, jour: string | null) => {
    setStatutEnAttente(null);
    upsertAvancement({ ...cible, status: nouveau, date: jour });
  };

  const onStatusChange = (nouveau: PcaetAvancementStatus) => {
    const requise = getDateRequiseAvancement(nouveau);
    if (!requise) return enregistrer(nouveau, null);
    const dateConnue = avancement?.[requise] ?? null;
    if (dateConnue) return enregistrer(nouveau, dateConnue);
    setStatutEnAttente(nouveau);
  };

  return (
    <TableRow>
      <TableCell className="font-medium text-primary-9">{ligne.nom}</TableCell>
      <TableCell>{ligne.region}</TableCell>
      <TableCell className="text-sm">
        {getLibelleStatutAffiche(ligne.plateforme)}
      </TableCell>
      <CartographieStatutDeclareCell
        status={status}
        canEdit={canMutate}
        onChange={onStatusChange}
      />
      <CartographieDateCell
        date={date}
        canEdit={canMutate && dateRequise !== null}
        dateRequise={dateRequise !== null}
        onChange={(jour) => status && enregistrer(status, jour)}
      />
      <TableCell className="text-sm">
        {getLibelleStatutAffiche(ligne.publie)}
      </TableCell>
      <TableCell className="text-sm">
        {ligne.modifiePar && ligne.modifieLe && (
          <>
            <Button
              variant="underlined"
              size="xs"
              onClick={() => setIsHistoriqueOpen(true)}
            >
              {appLabels.cartographiePcaetModifiePar({
                nom: ligne.modifiePar,
                date: formatJour(ligne.modifieLe),
              })}
            </Button>
            <HistoriqueAvancementPublicModal
              collectiviteId={collectiviteId}
              collectiviteCibleId={ligne.collectiviteId}
              collectiviteNom={ligne.nom}
              openState={{
                isOpen: isHistoriqueOpen,
                setIsOpen: setIsHistoriqueOpen,
              }}
            />
          </>
        )}
      </TableCell>
      <TableCell>
        {canMutate && avancement && (
          <Button
            variant="grey"
            size="xs"
            icon="delete-bin-line"
            title={appLabels.cartographiePcaetEffacer}
            dataTest="demarches.cartographie-pcaet.effacer"
            onClick={() => deleteAvancement(cible)}
          />
        )}
      </TableCell>
    </TableRow>
  );
};
