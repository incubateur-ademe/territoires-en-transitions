import { RiCalendarLine } from '@remixicon/react';
import { appLabels } from '@/app/labels/catalog';
import { format, isValid, parseISO } from 'date-fns';
import { useState } from 'react';

import { FicheWithRelations } from '@tet/domain/plans';
import { Icon, Input, TableCell } from '@tet/ui';
import { useCanEditSousAction } from '../../data/use-can-edit-sous-action';
import { useUpdateSousAction } from '../../data/use-update-sous-action';

type Props = {
  sousAction: FicheWithRelations;
};

/**
 * Jour civil `yyyy-MM-dd` d'une date stockée, sans conversion de fuseau : le
 * champ envoie un jour civil, l'affichage doit restituer le même.
 */
const toJour = (date: string | null | undefined) =>
  date ? date.slice(0, 10) : '';

export const SousActionDateDebutCell = ({ sousAction }: Props) => {
  const canUpdate = useCanEditSousAction(sousAction);
  const { mutate: updateSousAction } = useUpdateSousAction();

  const jourDebut = toJour(sousAction.dateDebut);
  const jourFin = toJour(sousAction.dateFin);

  // `null` tant que l'utilisateur n'a rien saisi : le champ suit alors la
  // valeur courante, même si elle change pendant que la cellule est montée.
  const [saisie, setSaisie] = useState<string | null>(null);

  const onClose = () => {
    const jour = saisie;
    setSaisie(null);
    if (jour === null || jour === jourDebut) return;
    if (jour && !isValid(parseISO(jour))) return;
    if (jour && jourFin && jour > jourFin) return;
    updateSousAction({
      ficheId: sousAction.id,
      ficheFields: { dateDebut: jour || null },
    });
  };

  return (
    <TableCell
      canEdit={canUpdate}
      edit={{
        onClose,
        renderOnEdit: () => (
          <Input
            containerClassname="grow border-none"
            className="w-40 border-grey-3 p-1"
            type="date"
            min="1900-01-01"
            max={jourFin || '2100-01-01'}
            autoFocus
            value={saisie ?? jourDebut}
            onChange={(e) => setSaisie(e.target.value)}
          />
        ),
      }}
    >
      {jourDebut ? (
        <span className="flex items-baseline gap-2 text-primary-9">
          <Icon icon={<RiCalendarLine />} size="sm" />
          {format(parseISO(jourDebut), 'dd/MM/yyyy')}
        </span>
      ) : (
        <div className="text-center text-grey-6">
          {canUpdate ? appLabels.selectionner : ''}
        </div>
      )}
    </TableCell>
  );
};
