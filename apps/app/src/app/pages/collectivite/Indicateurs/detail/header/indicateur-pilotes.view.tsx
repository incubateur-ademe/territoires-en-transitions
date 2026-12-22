import { RiBriefcaseLine, RiUserLine } from '@remixicon/react';
import ServiceTagDropdown from '@/app/collectivites/tags/service-tag.dropdown';
import { appLabels } from '@/app/labels/catalog';
import ListWithTooltip from '@/app/ui/lists/ListWithTooltip';
import { MetadataItem, MetadataItemPersonne } from '@/app/ui/metadata-line';
import { SANS_PILOTE_LABEL } from '@tet/domain/plans';
import { InlineEditWrapper } from '@tet/ui';
import { useIndicateurData } from '../context/indicateur-data.context';
import { useIndicateurActions } from '../context/indicateur-actions.context';

type Props = {
  isReadonly: boolean;
};

export const IndicateurPilotes = ({ isReadonly }: Props) => {
  const { indicateur } = useIndicateurData();
  const { updateIndicateur } = useIndicateurActions();

  return (
    <MetadataItemPersonne
      dataTest="indicateurs.detail.personnes-pilotes"
      hideSeparator
      icon={<RiUserLine />}
      isReadOnly={isReadonly}
      label={{
        one: appLabels.pilote(),
        many: appLabels.pilote({ plural: true }),
      }}
      emptyLabel={SANS_PILOTE_LABEL}
      compact
      personnes={(indicateur.pilotes ?? []).map((p) => ({
        tagId: p.tagId,
        userId: p.userId,
        tagName: p.tagId ? p.nom : null,
        userName: p.userId ? p.nom : null,
      }))}
      onChange={(personnes) =>
        updateIndicateur({
          pilotes: personnes.map(({ tagId, userId }) => ({ tagId, userId })),
        })
      }
    />
  );
};

export const IndicateurServicesPilotes = ({ isReadonly }: Props) => {
  const { indicateur } = useIndicateurData();
  const { updateIndicateur } = useIndicateurActions();

  const services = indicateur.services ?? [];

  return (
    <InlineEditWrapper
      disabled={isReadonly}
      renderOnEdit={({ openState }) => (
        <ServiceTagDropdown
          dataTest="indicateurs.detail.services-pilotes-dropdown"
          buttonClassName="border-none"
          values={services.map((s) => s.id)}
          onChange={({ values }) => updateIndicateur({ services: values })}
          openState={openState}
        />
      )}
    >
      <MetadataItem
        dataTest="indicateurs.detail.services-pilotes"
        hideSeparator
        interactive={!isReadonly}
        icon={<RiBriefcaseLine />}
        label={
          services.length > 1
            ? appLabels.servicePilote({ plural: true })
            : appLabels.servicePilote()
        }
        value={
          services.length ? (
            <ListWithTooltip list={services.map((s) => s.nom)} />
          ) : null
        }
        emptyLabel={appLabels.servicePiloteSans}
      />
    </InlineEditWrapper>
  );
};
