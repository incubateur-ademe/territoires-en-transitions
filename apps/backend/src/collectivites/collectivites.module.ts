import { AnalysisModule } from './analysis/analysis.module';
import { Logger, Module } from '@nestjs/common';
import { CollectiviteCrudRouter } from '@tet/backend/collectivites/collectivite-crud/collectivite-crud.router';
import CollectiviteCrudService from '@tet/backend/collectivites/collectivite-crud/collectivite-crud.service';
import { CollectivitePreferencesRepository } from '@tet/backend/collectivites/collectivite-preferences/collectivite-preferences.repository';
import { CollectivitePreferencesRouter } from '@tet/backend/collectivites/collectivite-preferences/collectivite-preferences.router';
import { CollectivitePreferencesService } from '@tet/backend/collectivites/collectivite-preferences/collectivite-preferences.service';
import { AddRapportVisiteRepository } from '@tet/backend/collectivites/documents/add-rapport-visite/add-rapport-visite.repository';
import { AddRapportVisiteRouter } from '@tet/backend/collectivites/documents/add-rapport-visite/add-rapport-visite.router';
import { AddRapportVisiteService } from '@tet/backend/collectivites/documents/add-rapport-visite/add-rapport-visite.service';
import { CollectiviteDocumentsAccessService } from '@tet/backend/collectivites/documents/collectivite-documents-access.service';
import { GetDownloadUrlRepository } from '@tet/backend/collectivites/documents/get-download-url/get-download-url.repository';
import { GetDownloadUrlRouter } from '@tet/backend/collectivites/documents/get-download-url/get-download-url.router';
import { GetDownloadUrlService } from '@tet/backend/collectivites/documents/get-download-url/get-download-url.service';
import { ListBibliothequeDocumentsRepository } from '@tet/backend/collectivites/documents/list-bibliotheque-documents/list-bibliotheque-documents.repository';
import { ListBibliothequeDocumentsRouter } from '@tet/backend/collectivites/documents/list-bibliotheque-documents/list-bibliotheque-documents.router';
import { ListBibliothequeDocumentsService } from '@tet/backend/collectivites/documents/list-bibliotheque-documents/list-bibliotheque-documents.service';
import { CreateUploadTokenRouter } from '@tet/backend/collectivites/documents/create-upload-token/create-upload-token.router';
import { CreateUploadTokenService } from '@tet/backend/collectivites/documents/create-upload-token/create-upload-token.service';
import { EditPreuveDocumentRepository } from '@tet/backend/collectivites/documents/edit-preuve-document/edit-preuve-document.repository';
import { EditPreuveDocumentRouter } from '@tet/backend/collectivites/documents/edit-preuve-document/edit-preuve-document.router';
import { EditPreuveDocumentService } from '@tet/backend/collectivites/documents/edit-preuve-document/edit-preuve-document.service';
import { StoreDocumentRouter } from '@tet/backend/collectivites/documents/store-document/store-document.router';
import { StoreDocumentService } from '@tet/backend/collectivites/documents/store-document/store-document.service';
import { UpdateDocumentRouter } from '@tet/backend/collectivites/documents/update-document/update-document.router';
import { UpdateDocumentService } from '@tet/backend/collectivites/documents/update-document/update-document.service';
import { ImportCollectiviteRelationsRouter } from '@tet/backend/collectivites/import-collectivite-relations/import-collectivite-relations.router';
import { ImportCollectiviteRelationsService } from '@tet/backend/collectivites/import-collectivite-relations/import-collectivite-relations.service';
import { ImportPerimetresEpciRouter } from '@tet/backend/collectivites/import-perimetres-epci/import-perimetres-epci.router';
import { ImportPerimetresEpciService } from '@tet/backend/collectivites/import-perimetres-epci/import-perimetres-epci.service';
import { ExportConnectService } from '@tet/backend/collectivites/membres/sync-membres-with-crm-connect/export-connect.service';
import { RecherchesRepository } from '@tet/backend/collectivites/recherches/recherches.repository';
import { RecherchesRouter } from '@tet/backend/collectivites/recherches/recherches.router';
import RecherchesService from '@tet/backend/collectivites/recherches/recherches.service';
import { ListTagsRepository } from '@tet/backend/collectivites/tags/list-tags/list-tags.repository';
import { ListTagsRouter } from '@tet/backend/collectivites/tags/list-tags/list-tags.router';
import { ListTagsService } from '@tet/backend/collectivites/tags/list-tags/list-tags.service';
import { MutateTagRepository } from '@tet/backend/collectivites/tags/mutate-tag/mutate-tag.repository';
import { MutateTagRouter } from '@tet/backend/collectivites/tags/mutate-tag/mutate-tag.router';
import { MutateTagService } from '@tet/backend/collectivites/tags/mutate-tag/mutate-tag.service';
import { PersonneTagRouter } from '@tet/backend/collectivites/tags/personnes/personne-tag.router';
import { PersonneTagService } from '@tet/backend/collectivites/tags/personnes/personne-tag.service';
import { TransactionModule } from '@tet/backend/utils/transaction/transaction.module';
import { TrackingModule } from '@tet/backend/utils/tracking/tracking.module';
import { NotificationsModule } from '@tet/backend/utils/notifications/notifications.module';
import { CollectiviteController } from './collectivite.controller';
import { CollectivitesCoreModule } from './collectivites-core.module';
import { CollectivitesRouter } from './collectivites.router';
import { DiscussionApplicationService } from './discussions/application/discussion-application.service';
import { DiscussionDomainService } from './discussions/domain/discussion-domain-service';
import { DiscussionQueryService } from './discussions/domain/discussion-query-service';
import { ListDiscussionService } from './discussions/domain/list-discussion-service';
import { DiscussionRepositoryImpl } from './discussions/infrastructure/discussion.repository.impl';
import { DiscussionRouter } from './discussions/presentation/discussion.router';
import DocumentService from './documents/document.service';
import { DocumentsRouter } from './documents/documents.router';
import { ScanFichiersModule } from './documents/scan-fichiers/scan-fichiers.module';
import { ListCategoriesRouter } from './handle-categories/list-categories.router';
import ListCategoriesService from './handle-categories/list-categories.service';

import { ListCollectivitesRouter } from './list-collectivites/list-collectivites.router';
import ListCollectivitesService from './list-collectivites/list-collectivites.service';
import { ImportCorrespondantsRouter } from './membres/import-correspondants/import-correspondants.router';
import { ImportCorrespondantsService } from './membres/import-correspondants/import-correspondants.service';
import { ResolveServiceRepository } from './membres/import-correspondants/resolve-service.repository';
import { SendInvitationCorrespondantService } from './membres/import-correspondants/send-invitation-correspondant.service';
import { SendInvitationService } from './membres/invite-membre/send-invitation.service';
import { ListAdminContactsService } from './membres/list-admin-contacts/list-admin-contacts.service';
import { ListMembresService } from './membres/list-membres/list-membres.service';
import { ListPendingInvitationsService } from './membres/list-pending-invitations/list-pending-invitations.service';
import { CollectiviteMembresRouter } from './membres/membres.router';
import { ConsumePendingInvitationsService } from './membres/consume-pending-invitations/consume-pending-invitations.service';
import { InvitationService } from './membres/mutate-invitations/invitation.service';
import { InvitationsRouter } from './membres/mutate-invitations/invitations.router';
import { MutateMembresRepository } from './membres/mutate-membres/mutate-membres.repository';
import { MutateMembresService } from './membres/mutate-membres/mutate-membres.service';
import { PersonnalisationsModule } from './personnalisations/personnalisations.module';
import { PersonnesRouter } from './personnes.router';
import { PertinenceLeviersModule } from './pertinence-leviers/pertinence-leviers.module';
import GroupementsService from './services/groupements.service';
import { PersonnesService } from './services/personnes.service';
import { GetSiteCollectiviteService } from './site/get-site-collectivite/get-site-collectivite.service';
import { GetSiteContourCollectiviteService } from './site/get-site-contour-collectivite/get-site-contour-collectivite.service';
import { GetSiteStatsHeroSectionService } from './site/get-site-stats-hero-section/get-site-stats-hero-section.service';
import { ListSiteCarteService } from './site/list-site-carte/list-site-carte.service';
import { ListSiteCollectivitesActivesService } from './site/list-site-collectivites-actives/list-site-collectivites-actives.service';
import { InvalidateVueNationaleCacheService } from './site/invalidate-vue-nationale-cache/invalidate-vue-nationale-cache.service';
import { SearchSiteCollectivitesService } from './site/search-site-collectivites/search-site-collectivites.service';
import { SiteRouter } from './site/site.router';

@Module({
  imports: [
    AnalysisModule,
    CollectivitesCoreModule,
    PersonnalisationsModule,
    PertinenceLeviersModule,
    TransactionModule,
    NotificationsModule,
    ScanFichiersModule,
    TrackingModule,
  ],
  providers: [
    CollectivitesRouter,
    SearchSiteCollectivitesService,
    GetSiteCollectiviteService,
    ListSiteCarteService,
    ListSiteCollectivitesActivesService,
    GetSiteContourCollectiviteService,
    InvalidateVueNationaleCacheService,
    GetSiteStatsHeroSectionService,
    SiteRouter,
    ListMembresService,
    ListAdminContactsService,
    ListPendingInvitationsService,
    InvitationService,
    ConsumePendingInvitationsService,
    SendInvitationService,
    InvitationsRouter,
    ResolveServiceRepository,
    SendInvitationCorrespondantService,
    ImportCorrespondantsService,
    ImportCorrespondantsRouter,

    MutateMembresRepository,
    MutateMembresService,
    CollectiviteMembresRouter,
    GroupementsService,
    PersonnesService,
    PersonnesRouter,
    ListCategoriesService,
    ListCategoriesRouter,
    StoreDocumentService,
    StoreDocumentRouter,
    CollectiviteDocumentsAccessService,
    CreateUploadTokenService,
    CreateUploadTokenRouter,
    GetDownloadUrlRepository,
    GetDownloadUrlService,
    GetDownloadUrlRouter,
    ListBibliothequeDocumentsRepository,
    ListBibliothequeDocumentsService,
    ListBibliothequeDocumentsRouter,
    UpdateDocumentService,
    UpdateDocumentRouter,
    EditPreuveDocumentRepository,
    EditPreuveDocumentService,
    EditPreuveDocumentRouter,
    AddRapportVisiteRepository,
    AddRapportVisiteService,
    AddRapportVisiteRouter,
    DocumentsRouter,
    DocumentService,
    PersonneTagService,
    PersonneTagRouter,
    MutateTagService,
    MutateTagRepository,
    MutateTagRouter,
    ListTagsService,
    ListTagsRepository,
    ListTagsRouter,
    ListCollectivitesRouter,
    ListCollectivitesService,
    CollectiviteCrudService,
    CollectiviteCrudRouter,
    ExportConnectService,
    RecherchesRepository,
    RecherchesService,
    RecherchesRouter,
    ImportCollectiviteRelationsService,
    ImportCollectiviteRelationsRouter,
    ImportPerimetresEpciService,
    ImportPerimetresEpciRouter,
    CollectivitePreferencesRepository,
    CollectivitePreferencesService,
    CollectivitePreferencesRouter,
    DiscussionRouter,
    DiscussionApplicationService,
    DiscussionDomainService,
    DiscussionQueryService,
    ListDiscussionService,
    {
      provide: Logger,
      useValue: new Logger('DiscussionApplicationService'),
    },
    {
      provide: 'DiscussionRepository',
      useClass: DiscussionRepositoryImpl,
    },
  ],
  exports: [
    InvalidateVueNationaleCacheService,
    CollectivitesCoreModule,
    CollectivitesRouter,
    ListMembresService,
    CollectiviteMembresRouter,
    GroupementsService,
    PersonnesRouter,
    ListCategoriesService,
    ListCategoriesRouter,
    StoreDocumentService,
    StoreDocumentRouter,
    UpdateDocumentService,
    UpdateDocumentRouter,
    GetDownloadUrlService,
    DocumentService,
    DocumentsRouter,
    ListCollectivitesService,
    PersonneTagService,
    MutateTagService,
    MutateTagRepository,
    MutateTagRouter,
    ListTagsService,
    ListTagsRepository,
    ListTagsRouter,
    CollectiviteCrudService,
    CollectiviteCrudRouter,
    RecherchesService,
    RecherchesRouter,
    ImportCollectiviteRelationsService,
    ImportCollectiviteRelationsRouter,
    ImportPerimetresEpciService,
    ImportPerimetresEpciRouter,
    CollectivitePreferencesRepository,
    CollectivitePreferencesRouter,
    CollectivitePreferencesService,
    DiscussionRouter,
    DiscussionApplicationService,
    DiscussionDomainService,
  ],
  controllers: [CollectiviteController],
})
export class CollectivitesModule {}
