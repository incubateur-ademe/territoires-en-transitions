import {
  RiCameraLine,
  RiDownloadLine,
  RiFolderZipLine,
  RiMoreLine,
} from '@remixicon/react';
import { DownloadScoreModal } from '@/app/app/pages/collectivite/Referentiels/DownloadScore/download-score.modal';
import { SaveScoreModal } from '@/app/app/pages/collectivite/Referentiels/SaveScore/save-score.modal';
import { appLabels } from '@/app/labels/catalog';
import { useArchivesPanel } from '@/app/referentiels/archives-panel/archives-panel.provider';
import { useCurrentCollectivite } from '@tet/api/collectivites';
import { ReferentielId } from '@tet/domain/referentiels';
import { ButtonMenu, MenuAction } from '@tet/ui';
import { ReactElement, useState } from 'react';

export const ReferentielMenuButton = ({
  referentielId,
  collectiviteId,
}: {
  referentielId: ReferentielId;
  collectiviteId: number;
}): ReactElement => {
  const { hasReferentielPermission, nom: collectiviteNom } =
    useCurrentCollectivite();
  const canMutate = hasReferentielPermission(
    'referentiels.mutate',
    referentielId
  );

  const canAccessArchives = hasReferentielPermission(
    'referentiels.read_confidentiel',
    referentielId
  );
  const { openPanel } = useArchivesPanel();

  const [isDownloadOpen, setIsDownloadOpen] = useState(false);
  const [isSaveOpen, setIsSaveOpen] = useState(false);

  const telechargerAction: MenuAction = {
    label: appLabels.telechargerEtatDesLieux,
    icon: <RiDownloadLine />,
    onClick: () => setIsDownloadOpen(true),
  };
  const figerAction: MenuAction = {
    label: appLabels.figerEtatDesLieux,
    icon: <RiCameraLine />,
    onClick: () => setIsSaveOpen(true),
  };
  const telechargerDocumentsAction: MenuAction = {
    label: appLabels.telechargerTousLesDocuments,
    icon: <RiFolderZipLine />,
    onClick: () =>
      openPanel({
        collectiviteId,
        collectiviteNom,
        referentielId,
      }),
  };

  const menuActions: MenuAction[] = [
    telechargerAction,
    ...(canMutate ? [figerAction] : []),
    ...(canAccessArchives ? [telechargerDocumentsAction] : []),
  ];

  return (
    <>
      <ButtonMenu
        title={appLabels.editerReferentiel}
        icon={<RiMoreLine />}
        variant="grey"
        size="xs"
        menu={{
          className: 'max-w-96',
          actions: menuActions,
        }}
      />
      {isDownloadOpen && (
        <DownloadScoreModal
          collectiviteId={collectiviteId}
          referentielId={referentielId}
          openState={{ isOpen: isDownloadOpen, setIsOpen: setIsDownloadOpen }}
        />
      )}
      {isSaveOpen && (
        <SaveScoreModal
          collectiviteId={collectiviteId}
          referentielId={referentielId}
          openState={{ isOpen: isSaveOpen, setIsOpen: setIsSaveOpen }}
          when="now"
        />
      )}
    </>
  );
};
