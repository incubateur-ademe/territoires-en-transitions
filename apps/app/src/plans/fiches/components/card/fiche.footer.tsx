import {
  RiBriefcaseLine,
  RiCalendarLine,
  RiLoopLeftLine,
  RiUserLine,
} from '@remixicon/react';
import { appLabels } from '@/app/labels/catalog';
import ListWithTooltip from '@/app/ui/lists/ListWithTooltip';
import { getTextFormattedDate } from '@/app/utils/formatUtils';
import { PersonneTagOrUser, Tag } from '@tet/domain/collectivites';
import { Icon } from '@tet/ui';
import classNames from 'classnames';
import { ReactNode } from 'react';
import { isBefore, startOfToday } from 'date-fns';

type FicheFooterProps = {
  pilotes: PersonneTagOrUser[] | null | undefined;
  services: Tag[] | null | undefined;
  dateDeFin: string | null | undefined;
  ameliorationContinue: boolean | null | undefined;
  /** Mention ajoutée en fin de ligne, après les pilotes et services. */
  extra?: ReactNode;
};

export const FicheFooter = ({
  pilotes,
  services,
  dateDeFin,
  ameliorationContinue,
  extra,
}: FicheFooterProps) => {
  const hasPilotes = !!pilotes && pilotes.length > 0;
  const hasServices = !!services && services.length > 0;
  const hasDateDeFin = !!dateDeFin;

  const isLate = hasDateDeFin && isBefore(new Date(dateDeFin), startOfToday());

  return (
    <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-primary-10 min-h-5">
      {/* Date de fin prévisionnelle */}
      {!!dateDeFin && (
        <span
          title="Échéance"
          className={classNames({ 'text-error-1': isLate })}
        >
          <Icon icon={<RiCalendarLine />} size="sm" className="mr-1" />
          {getTextFormattedDate({
            date: dateDeFin,
            shortMonth: true,
          })}
        </span>
      )}

      {/* Action récurrente */}
      {!hasDateDeFin && ameliorationContinue && (
        <span title="Échéance">
          <Icon icon={<RiLoopLeftLine />} size="sm" className="mr-1" />
          {appLabels.tousLesAns}
        </span>
      )}

      {/* Personnes pilote */}
      {hasPilotes && (
        <>
          {(hasDateDeFin || ameliorationContinue) && (
            <div className="w-[0.5px] h-4 bg-grey-5" />
          )}
          <ListWithTooltip
            title={appLabels.pilote()}
            list={
              pilotes
                .map((p) => p?.nom)
                .filter((nom) => Boolean(nom)) as string[]
            }
            icon={<RiUserLine />}
          />
        </>
      )}

      {/* Services pilote */}
      {hasServices && (
        <>
          {(hasDateDeFin || ameliorationContinue || hasPilotes) && (
            <div className="w-[0.5px] h-4 bg-grey-5" />
          )}
          <ListWithTooltip
            title={appLabels.directionOuServicePilote()}
            list={services.map((s) => s.nom)}
            icon={<RiBriefcaseLine />}
          />
        </>
      )}

      {extra && (
        <>
          {(hasDateDeFin ||
            ameliorationContinue ||
            hasPilotes ||
            hasServices) && <div className="w-[0.5px] h-4 bg-grey-5" />}
          {extra}
        </>
      )}
    </div>
  );
};
