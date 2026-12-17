'use client';

import { AddRapportVisiteModal } from '@/app/collectivites/documents/add-rapport-visite.modal';
import { ReferentielDocumentCard } from '@/app/collectivites/documents/bibliotheque/referentiel-document.card';
import { appLabels } from '@/app/labels/catalog';
import SpinnerLoader from '@/app/ui/shared/SpinnerLoader';
import { useCurrentCollectivite } from '@tet/api/collectivites';
import { Alert } from '@tet/ui';
import {
  useGetReferentielDefinitionFromContext,
  useReferentielId,
} from '../referentiel-context';
import { useListDocumentsReferentiel } from './data/use-list-documents-referentiel';
import { groupeParDemande } from './groupeParDemande';
import {
  addInfoToEntry,
  PreuvesLabellisation,
} from './preuves-labellisation.list';
import { PreuvesTable } from './PreuvesTable';
import { useTableData } from './useTableData';

export const DocumentsView = () => {
  const { collectiviteId, hasCollectivitePermission } =
    useCurrentCollectivite();
  const isReadOnly = !hasCollectivitePermission('referentiels.mutate');

  const referentielId = useReferentielId();
  const hierarchie = useGetReferentielDefinitionFromContext()?.hierarchie ?? [];
  const tableData = useTableData(referentielId);

  const documents = useListDocumentsReferentiel({
    collectiviteId,
    referentielId,
  });
  const { labellisation, audit, rapport } =
    documents.status === 'loaded'
      ? documents.documents
      : { labellisation: [], audit: [], rapport: [] };

  const demandesLabellisationEtAudit = Object.entries(
    groupeParDemande([...labellisation, ...audit], referentielId)
  )
    .map(addInfoToEntry)
    .sort((a, b) => b.info.timestamp - a.info.timestamp);

  const showRapports = referentielId === 'cae' || referentielId === 'eci';

  const showDemandesLabellisationEtAudit =
    demandesLabellisationEtAudit.length > 0;

  const showDocumentsTitle = showDemandesLabellisationEtAudit || showRapports;

  const showEmptyRapportsMessage =
    isReadOnly && documents.status === 'loaded' && rapport.length === 0;

  return (
    <div data-test="BibliothequeDocs" className="flex flex-col gap-8">
      {documents.status === 'loading' && <SpinnerLoader className="m-auto" />}
      {documents.status === 'error' && (
        <Alert state="error" title={appLabels.erreurChargementDocuments} />
      )}
      {showDemandesLabellisationEtAudit && (
        <section data-test="labellisation">
          <h2 className="mb-6 text-2xl">
            {appLabels.documentsAuditEtLabellisationReferentiel}
          </h2>
          <PreuvesLabellisation demandes={demandesLabellisationEtAudit} />
        </section>
      )}
      {showRapports && (
        <section data-test="rapports">
          <h2 className="mb-6 text-2xl">
            {appLabels.rapportsDeVisiteAnnuelle}
          </h2>
          {!isReadOnly && <AddRapportVisiteModal />}
          {showEmptyRapportsMessage && (
            <p>{appLabels.aucunRapportVisiteAnnuelle}</p>
          )}
          {rapport.map((preuve) => (
            <div className="py-4" key={preuve.id}>
              <ReferentielDocumentCard preuve={preuve} />
            </div>
          ))}
        </section>
      )}
      <section>
        {showDocumentsTitle && (
          <h2 className="mb-6 text-2xl">{appLabels.documents}</h2>
        )}
        {hierarchie.length ? (
          <PreuvesTable
            tableData={tableData}
            referentielId={referentielId}
            hierarchie={hierarchie}
          />
        ) : (
          <SpinnerLoader className="m-auto" />
        )}
      </section>
    </div>
  );
};
