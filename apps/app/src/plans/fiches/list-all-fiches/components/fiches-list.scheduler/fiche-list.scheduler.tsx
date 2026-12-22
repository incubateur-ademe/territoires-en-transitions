import { RiInformationLine } from '@remixicon/react';
import { appLabels } from '@/app/labels/catalog';
import { Fiche } from '@/app/plans/fiches/data/use-get-fiche';
import { Scheduler } from '@/app/plans/fiches/list-all-fiches/components/fiches-list.scheduler/bryntum-scheduler/scheduler';
import { toSchedulerEvent } from '@/app/plans/fiches/list-all-fiches/components/fiches-list.scheduler/bryntum-scheduler/to-sheduler-event';
import '@bryntum/scheduler/scheduler.stockholm.css';
import { Alert, Badge, ButtonMenu } from '@tet/ui';
import { cn } from '@tet/ui/utils/cn';
import './bryntum-scheduler/scheduler.css';

type Props = {
  fiches: Fiche[];
  isLoading: boolean;
  fichesPerPage: number;
};

export const FicheListScheduler = ({
  fiches,
  isLoading,
  fichesPerPage,
}: Props) => {
  const events = toSchedulerEvent(fiches);

  const nbFiches =
    fiches.length < fichesPerPage ? fiches.length : fichesPerPage;
  const rowHeight = 72;
  const timeAxisHeight = 65;
  const margin = 16;
  const height = rowHeight * nbFiches + timeAxisHeight + margin;

  return (
    <div
      id="fa-scheduler"
      className="relative flex flex-col"
      style={{ height, minHeight: '80vh' }}
    >
      <MenuAide />
      <Scheduler events={events} isLoading={isLoading} />
    </div>
  );
};

const MenuAide = () => (
  <ButtonMenu
    className={cn('absolute top-20 right-4 z-[1]')}
    variant="outlined"
    size="xs"
    icon={<RiInformationLine />}
    menu={{
      placement: 'bottom-end',
      hoverConfig: { enabled: true, move: false },
      className: 'max-w-none p-0',
      startContent: (
        <Alert
          description={
            <div className="flex flex-col gap-3 mt-0.5 pr-8">
              <p className="mb-0 text-sm">
                {appLabels.schedulerActionsSansDates}
              </p>
              <div className="h-px bg-primary-3" />
              <p className="mb-0 font-bold text-info-1">
                {appLabels.raccourcisSouris}
              </p>
              <ul className="mb-0 text-sm [&>li]:flex [&>li]:items-center [&>li]:gap-1 [&>li]:pb-3">
                <li>
                  {appLabels.schedulerZoomer} <Badge title="ctrl" size="xs" />{' '}
                  {'+'}
                  <Badge title="scroll" size="xs" />
                </li>
                <li>
                  {appLabels.schedulerDeplacement}{' '}
                  <Badge title="shift" size="xs" /> {'+'}
                  <Badge title="scroll" size="xs" />
                </li>
              </ul>
            </div>
          }
        />
      ),
    }}
  >
    {appLabels.aide}
  </ButtonMenu>
);
