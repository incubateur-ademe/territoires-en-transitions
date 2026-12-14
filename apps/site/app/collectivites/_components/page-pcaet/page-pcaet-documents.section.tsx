'use client';

import { getSiteTrpcClient } from '@/site/src/trpc/trpc-client';
import { getLocalDateString } from '@/site/src/utils/getLocalDateString';
import {
  computeDemarcheDocumentsCoverage,
  DemarcheTypeEnum,
  toDemarcheDocumentsVue,
  type DemarcheDocumentAdditional,
  type DemarcheDocumentDepose,
  type PagePcaetAvis,
  type PagePcaetDocuments,
  type PcaetAvisAuTitreDe,
} from '@tet/domain/demarches';
import { Alert, Button, Card } from '@tet/ui';
import {
  DemarcheDocumentsTable,
  DemarcheSection,
  DocumentsBloc,
} from '@tet/views';
import { ComponentProps, useMemo, useState } from 'react';

const noop = () => undefined;

const avisTitreLabels: Record<PcaetAvisAuTitreDe, string> = {
  prefet_region: 'Avis du préfet de région',
  president_region: 'Avis du président du conseil régional',
};

const AvisListe = ({
  avis,
  onDownload,
}: {
  avis: PagePcaetAvis[];
  onDownload: (fichierId: number) => void;
}) => (
  <ul className="m-0 flex list-none flex-col gap-2 p-0">
    {avis.map((unAvis) => (
      <li
        key={unAvis.id}
        data-test={`site.page-pcaet.documents.avis-${unAvis.auTitreDe}`}
        className="m-0 p-0"
      >
        <Card className="flex-row flex-wrap items-start gap-3 p-3 text-sm font-normal">
          <div className="flex min-w-0 flex-1 flex-col gap-1">
            <span className="font-medium text-primary-9">
              {avisTitreLabels[unAvis.auTitreDe]}
            </span>
            <span className="text-grey-7">
              {`Rendu le ${getLocalDateString(new Date(unAvis.renduLe))} par ${
                unAvis.emetteur
              }`}
            </span>
          </div>
          <div className="flex flex-col items-end gap-2">
            {unAvis.pieces.map((piece) => (
              <Button
                key={piece.id}
                variant="outlined"
                size="xs"
                icon="download-line"
                disabled={piece.filesize === null}
                onClick={() => onDownload(piece.id)}
              >
                {piece.filename}
              </Button>
            ))}
          </div>
        </Card>
      </li>
    ))}
  </ul>
);

export const PagePcaetDocumentsSection = ({
  pcaetId,
  documents,
}: {
  pcaetId: number;
  documents: PagePcaetDocuments;
}) => {
  const vue = useMemo(() => toDemarcheDocumentsVue(documents), [documents]);
  const coverage = useMemo(() => computeDemarcheDocumentsCoverage(vue), [vue]);
  const [isDownloadError, setIsDownloadError] = useState(false);

  const download = async (fichierId: number) => {
    setIsDownloadError(false);
    try {
      const { url } =
        await getSiteTrpcClient().demarches.pcaet.getPagePcaetDocumentUrl.query(
          { pcaetId, fichierId }
        );
      window.location.assign(url);
    } catch {
      setIsDownloadError(true);
    }
  };

  const downloadPiece = ({
    fichier,
  }: DemarcheDocumentDepose | DemarcheDocumentAdditional) => {
    if (fichier) {
      download(fichier.id);
    }
  };

  const tableProps: ComponentProps<typeof DemarcheDocumentsTable> = {
    demarcheType: DemarcheTypeEnum.PCAET,
    etape: 'aval',
    config: vue.config,
    definitions: vue.definitions,
    documents: vue.documents,
    documentsAdditional: vue.documentsAdditional,
    coverage,
    isEtapeReadonly: true,
    hideEmptyRows: true,
    onAddFichier: noop,
    onRemoveDocument: noop,
    onToggleCouverture: noop,
    onCreateAdditional: noop,
    onRenameAdditional: noop,
    onAddFichierAdditional: noop,
    onRemoveAdditional: noop,
    onDownload: downloadPiece,
    onDownloadAdditional: downloadPiece,
  };

  return (
    <DemarcheSection
      title="Documents"
      description="Consultez les pièces déposées par la collectivité pour ce PCAET, et les avis rendus sur son projet."
      className="gap-2"
    >
      {isDownloadError && (
        <div role="alert">
          <Alert
            state="error"
            title="Le document n’a pas pu être téléchargé."
            description="Merci de réessayer dans un instant."
          />
        </div>
      )}
      <div className="flex flex-col gap-8">
        {documents.horsPlateforme ? (
          <DemarcheDocumentsTable {...tableProps} mergeEtapes />
        ) : (
          <>
            <DocumentsBloc
              titre="Pièces de l’adoption"
              description="Les pièces qui complètent le dossier après les avis, jusqu’à la délibération d’adoption."
            >
              <DemarcheDocumentsTable {...tableProps} section="adoption" />
            </DocumentsBloc>
            <DocumentsBloc
              titre="Dossier soumis aux avis"
              description="Les pièces transmises pour avis, avec les mises à jour apportées ensuite."
            >
              <DemarcheDocumentsTable
                {...tableProps}
                section="dossier-transmis"
              />
            </DocumentsBloc>
          </>
        )}
        {documents.avis.length > 0 && (
          <DocumentsBloc
            titre="Avis"
            description="Les avis rendus sur le projet de PCAET avant son adoption."
          >
            <AvisListe avis={documents.avis} onDownload={download} />
          </DocumentsBloc>
        )}
      </div>
    </DemarcheSection>
  );
};
