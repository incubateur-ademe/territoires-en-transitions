import { VueNationaleStatutBadge } from '@/site/app/collectivites/_components/vue-nationale/vue-nationale-statut.badge';
import {
  getFaitsResumePcaet,
  getMentionPrecedent,
  getPhraseResumePcaet,
  getTitreResumePcaet,
  PcaetStatutPublicEnum,
  type ResumePcaetCollectivite,
} from '@tet/domain/demarches';
import { Button, Card } from '@tet/ui';
import classNames from 'classnames';
import {
  getResumePcaetAccentClassName,
  getResumePcaetHref,
  getResumePcaetPrecedentHref,
} from './resume-pcaet.utils';

export const PlanClimatCard = ({
  resume,
}: {
  resume: ResumePcaetCollectivite;
}) => {
  const faits = getFaitsResumePcaet(resume);
  const href = getResumePcaetHref(resume);
  const precedentHref = getResumePcaetPrecedentHref(resume);
  const mentionPrecedent = getMentionPrecedent(resume.precedent);
  const adopteSansPage =
    !href && resume.statut === PcaetStatutPublicEnum.ADOPTE;

  return (
    <Card
      className="p-0 gap-0 overflow-hidden font-normal"
      dataTest="fiche-collectivite.plan-climat"
    >
      <div
        className={classNames(
          'h-1 w-full',
          getResumePcaetAccentClassName(resume)
        )}
      />
      <div className="flex flex-col gap-5 p-6 md:p-8">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h3 className="mb-0 text-lg text-primary-9">
            {getTitreResumePcaet(resume)}
          </h3>
          <VueNationaleStatutBadge
            ligne={{
              statut: resume.statut,
              obligation: resume.obligation,
              etapeDemarche: resume.etapeDemarche,
            }}
          />
        </div>
        <p className="mb-0 text-grey-9">{getPhraseResumePcaet(resume)}</p>
        {mentionPrecedent && (
          <p className="mb-0 text-sm text-grey-8">{mentionPrecedent}</p>
        )}
        {faits.length > 0 && (
          <dl className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 m-0">
            {faits.map(({ libelle, valeur }) => (
              <div
                key={libelle}
                className="flex flex-col gap-0.5 rounded-lg bg-primary-1 px-4 py-3"
              >
                <dt className="text-xs font-bold uppercase text-primary-7">
                  {libelle}
                </dt>
                <dd className="m-0 text-sm font-bold text-primary-9">
                  {valeur}
                </dd>
              </div>
            ))}
          </dl>
        )}
        {(href || adopteSansPage || precedentHref) && (
          <div className="flex flex-wrap gap-3">
            {href && (
              <Button
                href={href}
                size="sm"
                icon="arrow-right-line"
                iconPosition="right"
                dataTest="fiche-collectivite.plan-climat.consulter"
              >
                Consulter le PCAET
              </Button>
            )}
            {adopteSansPage && (
              <Button
                disabled
                size="sm"
                icon="arrow-right-line"
                iconPosition="right"
                dataTest="fiche-collectivite.plan-climat.consulter"
              >
                Consulter le PCAET
              </Button>
            )}
            {precedentHref && (
              <Button
                href={precedentHref}
                variant="outlined"
                size="sm"
                dataTest="fiche-collectivite.plan-climat.precedent"
              >
                Voir le PCAET précédent
              </Button>
            )}
          </div>
        )}
      </div>
    </Card>
  );
};
