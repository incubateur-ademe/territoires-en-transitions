import { getLocalDateString } from '@/site/src/utils/getLocalDateString';
import {
  getLibellePcaetRemplacePar,
  PagePcaetStatutEnum,
  type PagePcaetEnTete,
} from '@tet/domain/demarches';
import { Alert, Button, LinkList, LinkListItem } from '@tet/ui';
import { makePagePcaetUrl } from './page-pcaet-onglets.utils';

export const PagePcaetBandeauArchive = ({
  enTete,
}: {
  enTete: PagePcaetEnTete;
}) => {
  if (enTete.statut !== PagePcaetStatutEnum.ARCHIVE) return null;
  const { remplacePar } = enTete;
  return (
    <Alert
      state="warning"
      customIcon="archive-line"
      title={
        remplacePar
          ? getLibellePcaetRemplacePar(remplacePar, enTete.porteur)
          : 'PCAET archivé'
      }
      action={
        remplacePar ? (
          <Button
            size="sm"
            variant="outlined"
            href={makePagePcaetUrl({
              porteur: remplacePar.porteur,
              pcaetId: remplacePar.id,
            })}
            dataTest="pcaet-public.voir-pcaet-en-vigueur"
          >
            Voir le PCAET en vigueur
          </Button>
        ) : undefined
      }
    />
  );
};

export const PagePcaetHistorique = ({
  enTete,
}: {
  enTete: PagePcaetEnTete;
}) => {
  if (
    enTete.statut !== PagePcaetStatutEnum.ADOPTE ||
    enTete.historique.length === 0
  ) {
    return null;
  }
  return (
    <section className="flex flex-col gap-4">
      <h2 className="mb-0 text-primary-9 text-xl">PCAET précédents</h2>
      <LinkList dataTest="pcaet-public.historique">
        {enTete.historique.map((pcaet) => (
          <LinkListItem
            key={pcaet.id}
            title={pcaet.titre}
            description={
              pcaet.adopteLe
                ? `Adopté le ${getLocalDateString(new Date(pcaet.adopteLe))}`
                : undefined
            }
            icon="archive-line"
            href={makePagePcaetUrl({
              porteur: pcaet.porteur,
              pcaetId: pcaet.id,
            })}
          />
        ))}
      </LinkList>
    </section>
  );
};
