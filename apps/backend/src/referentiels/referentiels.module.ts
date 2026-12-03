import { BullModule } from '@nestjs/bullmq';
import { Module } from '@nestjs/common';
import { IndicateursModule } from '@tet/backend/indicateurs/indicateurs.module';
import { FichesModule } from '@tet/backend/plans/fiches/fiches.module';
import { ListActionExplicationsRepository } from '@tet/backend/referentiels/actions/list-action-explications/list-action-explications.repository';
import { ListActionStatutsRepository } from '@tet/backend/referentiels/actions/list-action-statuts/list-action-statuts.repository';
import { ReferentielsScoringController } from '@tet/backend/referentiels/compute-score/scores.controller';
import { LoadScoreComparisonService } from '@tet/backend/referentiels/export-score/load-score-comparison.service';
import ImportPreuveReglementaireDefinitionService from '@tet/backend/referentiels/import-preuve-reglementaire-definitions/import-preuve-reglementaire-definition.service';
import { ListLabellisationsController } from '@tet/backend/referentiels/labellisations/list-labellisations.controller';
import { ListLabellisationsService } from '@tet/backend/referentiels/labellisations/list-labellisations.service';
import { ScoreIndicatifModule } from '@tet/backend/referentiels/score-indicatif/score-indicatif.module';
import { ListSnapshotsController } from '@tet/backend/referentiels/snapshots/list-snapshots/list-snapshots.controller';
import { CollectivitesModule } from '../collectivites/collectivites.module';
import { PersonnalisationsModule } from '../collectivites/personnalisations/personnalisations.module';
import { SheetModule } from '../utils/google-sheets/sheet.module';
import { TrackingModule } from '../utils/tracking/tracking.module';
import { TransactionModule } from '../utils/transaction/transaction.module';
import { ActionPersonnalisationsRouter } from './action-personnalisations/action-personnalisations.router';
import { ActionPersonnalisationsService } from './action-personnalisations/action-personnalisations.service';
import { AddPreuveRepository } from './add-preuve/add-preuve.repository';
import { AddPreuveRouter } from './add-preuve/add-preuve.router';
import { AddPreuveService } from './add-preuve/add-preuve.service';
import ScoresService from './compute-score/scores.service';
import { CountPreuvesRouter } from './count-preuve/count-preuves.router';
import { CountPreuvesService } from './count-preuve/count-preuves.service';
import { GetReferentielDefinitionRouter } from './definitions/get-referentiel-definition/get-referentiel-definition.router';
import { GetReferentielController } from './definitions/get-referentiel-definition/get-referentiel.controller';
import { ExportScoreComparisonController } from './export-score/export-score-comparison.controller';
import { ExportScoreComparisonService } from './export-score/export-score-comparison.service';
import { GetReferentielRepository } from './get-referentiel/get-referentiel.repository';
import { GetReferentielService } from './get-referentiel/get-referentiel.service';
import { HandleMesurePilotesRouter } from './handle-mesure-pilotes/handle-mesure-pilotes.router';
import { HandleMesurePilotesService } from './handle-mesure-pilotes/handle-mesure-pilotes.service';
import { HandleMesuresServicesRouter } from './handle-mesure-services/handle-mesure-services.router';
import { HandleMesureServicesService } from './handle-mesure-services/handle-mesure-services.service';
import { HistoriqueRouter } from './historique/historique.router';
import { ListHistoriqueUtilisateurRepository } from './historique/list-historique-utilisateur/list-historique-utilisateur.repository';
import { ListHistoriqueUtilisateurService } from './historique/list-historique-utilisateur/list-historique-utilisateur.service';
import { ListHistoriqueRepository } from './historique/list-historique/list-historique.repository';
import { ListHistoriqueService } from './historique/list-historique/list-historique.service';
import { ImportReferentielController } from './import-referentiel/import-referentiel.controller';
import { ImportReferentielRepository } from './import-referentiel/import-referentiel.repository';
import { ImportReferentielService } from './import-referentiel/import-referentiel.service';
import { AddAuditDocumentRepository } from './labellisations/add-audit-document/add-audit-document.repository';
import { AddAuditDocumentRouter } from './labellisations/add-audit-document/add-audit-document.router';
import { AddAuditDocumentService } from './labellisations/add-audit-document/add-audit-document.service';
import { CreatePreuveRouter } from './labellisations/create-preuve/create-preuve.router';
import { CreatePreuveService } from './labellisations/create-preuve/create-preuve.service';
import { GetAuditEnCoursRepository } from './labellisations/get-audit-en-cours/get-audit-en-cours.repository';
import { GetLabellisationRouter } from './labellisations/get-labellisation.router';
import { GetLabellisationService } from './labellisations/get-labellisation.service';
import { HandleMesureAuditStatutRouter } from './labellisations/handle-mesure-audit-statut/handle-mesure-audit-statut.router';
import { ListMesureAuditStatutsRepository } from './labellisations/handle-mesure-audit-statut/list-mesure-audit-statuts.repository';
import { HandleMesureAuditStatutService } from './labellisations/handle-mesure-audit-statut/handle-mesure-audit-statut.service';
import { LabellisationService } from './labellisations/labellisation.service';
import { ListDocumentsAuditRouter } from './documents/list-documents-audit/list-documents-audit.router';
import { ListDocumentsDemandeLabellisationRouter } from './documents/list-documents-demande-labellisation/list-documents-demande-labellisation.router';
import { ReferentielDocumentsAccessService } from './documents/referentiel-documents-access.service';
import { ListDocumentsReferentielRepository } from './documents/list-documents-referentiel/list-documents-referentiel.repository';
import { ListDocumentsReferentielRouter } from './documents/list-documents-referentiel/list-documents-referentiel.router';
import { ListDocumentsReferentielService } from './documents/list-documents-referentiel/list-documents-referentiel.service';
import { ListDocumentsMesureRepository } from './documents/list-documents-mesure/list-documents-mesure.repository';
import { DownloadDocumentsMesureController } from './documents/download-documents-mesure/download-documents-mesure.controller';
import { DownloadDocumentsMesureService } from './documents/download-documents-mesure/download-documents-mesure.service';
import { ListDocumentsMesureRouter } from './documents/list-documents-mesure/list-documents-mesure.router';
import { ListDocumentsMesureService } from './documents/list-documents-mesure/list-documents-mesure.service';
import { ListDocumentsAuditRepository } from './documents/list-documents-audit/list-documents-audit.repository';
import { ListDocumentsDemandeLabellisationRepository } from './documents/list-documents-demande-labellisation/list-documents-demande-labellisation.repository';
import { ListDocumentsAuditService } from './documents/list-documents-audit/list-documents-audit.service';
import { ListDocumentsDemandeLabellisationService } from './documents/list-documents-demande-labellisation/list-documents-demande-labellisation.service';
import { RequestLabellisationRouter } from './labellisations/request-labellisation/request-labellisation.router';
import { RequestLabellisationService } from './labellisations/request-labellisation/request-labellisation.service';
import { StartAuditRouter } from './labellisations/start-audit/start-audit.router';
import { StartAuditService } from './labellisations/start-audit/start-audit.service';
import { UpdateAuditReportRouter } from './labellisations/update-audit-report/update-audit-report.router';
import { UpdateAuditReportService } from './labellisations/update-audit-report/update-audit-report.service';
import { ValidateAuditRouter } from './labellisations/validate-audit/validate-audit.router';
import { CloseDossierLabellisationService } from './labellisations/dossiers-labellisation/close-dossier-labellisation.service';
import { DossiersLabellisationRouter } from './labellisations/dossiers-labellisation/dossiers-labellisation.router';
import { HandleCotService } from './labellisations/dossiers-labellisation/handle-cot.service';
import { ListDossiersLabellisationRepository } from './labellisations/dossiers-labellisation/list-dossiers-labellisation.repository';
import { ListDossiersLabellisationService } from './labellisations/dossiers-labellisation/list-dossiers-labellisation.service';
import { UpdateDossierLabellisationService } from './labellisations/dossiers-labellisation/update-dossier-labellisation.service';
import { ValidateAuditService } from './labellisations/validate-audit/validate-audit.service';
import { ListActionDefinitionsRouter } from './list-actions/list-action-definitions.router';
import { ListActionDefinitionsService } from './list-actions/list-action-definitions.service';
import { ListActionsRouter } from './list-actions/list-actions.router';
import { ListActionsService } from './list-actions/list-actions.service';
import { DeletePreuvesArchiveService } from './preuves-archive/delete-preuves-archive/delete-preuves-archive.service';
import { GeneratePreuvesArchiveService } from './preuves-archive/generate-preuves-archive/generate-preuves-archive.service';
import { GeneratePreuvesArchiveWorker } from './preuves-archive/generate-preuves-archive/generate-preuves-archive.worker';
import { GetPreuvesArchiveRouter } from './preuves-archive/get-preuves-archive/get-preuves-archive.router';
import { GetPreuvesArchiveService } from './preuves-archive/get-preuves-archive/get-preuves-archive.service';
import { CollectAuditPreuvesService } from './preuves-archive/collect-audit-preuves/collect-audit-preuves.service';
import { ListPreuvesArchiveRouter } from './preuves-archive/list-preuves-archive/list-preuves-archive.router';
import { ListPreuvesArchiveService } from './preuves-archive/list-preuves-archive/list-preuves-archive.service';
import {
  PREUVES_ARCHIVE_JOB_OPTIONS,
  PREUVES_ARCHIVE_QUEUE_NAME,
} from './preuves-archive/preuves-archive.queue';
import { PreuvesArchiveRepository } from './preuves-archive/preuves-archive.repository';
import { RequestPreuvesArchiveRouter } from './preuves-archive/request-preuves-archive/request-preuves-archive.router';
import { RequestPreuvesArchiveService } from './preuves-archive/request-preuves-archive/request-preuves-archive.service';
import { ReferentielsCoreModule } from './referentiels-core.module';
import { SetScoreFromIndicateurRouter } from './set-score-from-indicateur/set-score-from-indicateur.router';
import { SetScoreFromIndicateurService } from './set-score-from-indicateur/set-score-from-indicateur.service';
import { ReferentielsRouter } from './referentiels.router';
import { ComputeReferentielEngagementService } from './reset-display-preferences/compute-referentiel-engagement.service';
import { ResetDisplayPreferencesRouter } from './reset-display-preferences/reset-display-preferences.router';
import { ResetDisplayPreferencesService } from './reset-display-preferences/reset-display-preferences.service';
import { ListSnapshotsService } from './snapshots/list-snapshots/list-snapshots.service';
import { SnapshotsRouter } from './snapshots/snapshots.router';
import { SnapshotsService } from './snapshots/snapshots.service';
import { BuildSwitchToTeContextService } from './switch-to-te/build-switch-to-te-context.service';
import { CreatePreSwitchSnapshotsService } from './switch-to-te/create-pre-switch-snapshots.service';
import { MigrateCollectiviteDataRepository } from './switch-to-te/migrate-collectivite-data/migrate-collectivite-data.repository';
import { MigrateCollectiviteDataService } from './switch-to-te/migrate-collectivite-data/migrate-collectivite-data.service';
import { RepairSwitchToTeStatutsRepository } from './switch-to-te/repair-switch-to-te-statuts/repair-switch-to-te-statuts.repository';
import { RepairSwitchToTeStatutsService } from './switch-to-te/repair-switch-to-te-statuts/repair-switch-to-te-statuts.service';
import { SwitchToTeRouter } from './switch-to-te/switch-to-te.router';
import { SwitchToTeService } from './switch-to-te/switch-to-te.service';
import { UpdateActionCommentaireHistoriqueRepository } from './update-action-commentaire/update-action-commentaire-historique.repository';
import { UpdateActionCommentaireRouter } from './update-action-commentaire/update-action-commentaire.router';
import { UpdateActionCommentaireService } from './update-action-commentaire/update-action-commentaire.service';
import { UpdateActionFichesRouter } from './update-action-fiches/update-action-fiches.router';
import { UpdateActionStatutHistoriqueRepository } from './update-action-statut/update-action-statut-historique.repository';
import { UpdateActionStatutRepository } from './update-action-statut/update-action-statut.repository';
import { UpdateActionStatutRouter } from './update-action-statut/update-action-statut.router';
import { UpdateActionStatutService } from './update-action-statut/update-action-statut.service';
import { UpdateRoleMesureRouter } from './labellisations/update-role-mesure/update-role-mesure.router';
import { UpdateRoleMesureService } from './labellisations/update-role-mesure/update-role-mesure.service';
@Module({
  imports: [
    CollectivitesModule,
    SheetModule,
    PersonnalisationsModule,
    IndicateursModule,
    FichesModule,
    ReferentielsCoreModule,
    ScoreIndicatifModule,
    TransactionModule,
    TrackingModule,
    BullModule.registerQueue({
      name: PREUVES_ARCHIVE_QUEUE_NAME,
      defaultJobOptions: PREUVES_ARCHIVE_JOB_OPTIONS,
    }),
  ],
  providers: [
    UpdateRoleMesureRouter,
    UpdateRoleMesureService,
    GetReferentielService,
    GetReferentielRepository,
    GetReferentielDefinitionRouter,
    ImportReferentielRepository,
    ImportReferentielService,
    ImportPreuveReglementaireDefinitionService,
    ReferentielsRouter,

    AddPreuveRepository,
    AddPreuveService,
    AddPreuveRouter,

    ListActionsService,
    ListActionsRouter,
    ListActionDefinitionsService,
    ListActionDefinitionsRouter,

    CountPreuvesService,
    CountPreuvesRouter,

    // Archive ZIP des preuves d'audit
    PreuvesArchiveRepository,
    CollectAuditPreuvesService,
    DeletePreuvesArchiveService,
    RequestPreuvesArchiveService,
    RequestPreuvesArchiveRouter,
    GetPreuvesArchiveService,
    GetPreuvesArchiveRouter,
    ListPreuvesArchiveService,
    ListPreuvesArchiveRouter,
    GeneratePreuvesArchiveService,
    GeneratePreuvesArchiveWorker,

    UpdateActionStatutHistoriqueRepository,
    ActionPersonnalisationsService,
    ActionPersonnalisationsRouter,

    UpdateActionStatutRepository,
    UpdateActionStatutService,
    UpdateActionStatutRouter,

    SetScoreFromIndicateurService,
    SetScoreFromIndicateurRouter,
    UpdateActionCommentaireHistoriqueRepository,
    UpdateActionCommentaireService,
    UpdateActionCommentaireRouter,
    UpdateActionFichesRouter,

    ScoresService,
    ListActionExplicationsRepository,
    ListActionStatutsRepository,
    ExportScoreComparisonService,
    LoadScoreComparisonService,

    SnapshotsService,
    SnapshotsRouter,
    ListSnapshotsService,

    // Labellisation
    LabellisationService,
    ListLabellisationsService,
    GetLabellisationService,
    GetLabellisationRouter,
    GetAuditEnCoursRepository,
    StartAuditService,
    StartAuditRouter,
    RequestLabellisationService,
    RequestLabellisationRouter,
    CreatePreuveService,
    CreatePreuveRouter,
    ReferentielDocumentsAccessService,
    ListDocumentsAuditRepository,
    ListDocumentsAuditService,
    ListDocumentsAuditRouter,
    ListDocumentsDemandeLabellisationRepository,
    ListDocumentsDemandeLabellisationService,
    ListDocumentsDemandeLabellisationRouter,
    ListDocumentsReferentielRepository,
    ListDocumentsReferentielService,
    ListDocumentsReferentielRouter,
    ListDocumentsMesureRepository,
    ListDocumentsMesureService,
    ListDocumentsMesureRouter,
    DownloadDocumentsMesureService,
    UpdateAuditReportService,
    UpdateAuditReportRouter,
    AddAuditDocumentRepository,
    AddAuditDocumentService,
    AddAuditDocumentRouter,
    ValidateAuditService,
    ValidateAuditRouter,
    ListDossiersLabellisationRepository,
    ListDossiersLabellisationService,
    UpdateDossierLabellisationService,
    CloseDossierLabellisationService,
    HandleCotService,
    DossiersLabellisationRouter,
    ListMesureAuditStatutsRepository,
    HandleMesureAuditStatutService,
    HandleMesureAuditStatutRouter,

    HandleMesurePilotesService,
    HandleMesurePilotesRouter,

    HandleMesureServicesService,
    HandleMesuresServicesRouter,

    ComputeReferentielEngagementService,
    ResetDisplayPreferencesService,
    ResetDisplayPreferencesRouter,

    SwitchToTeService,
    SwitchToTeRouter,
    CreatePreSwitchSnapshotsService,
    BuildSwitchToTeContextService,
    MigrateCollectiviteDataRepository,
    MigrateCollectiviteDataService,
    RepairSwitchToTeStatutsRepository,
    RepairSwitchToTeStatutsService,

    HistoriqueRouter,
    ListHistoriqueRepository,
    ListHistoriqueService,
    ListHistoriqueUtilisateurRepository,
    ListHistoriqueUtilisateurService,
  ],
  exports: [
    SnapshotsService,
    ListLabellisationsService,
    ListActionsService,
    ReferentielsRouter,
    HistoriqueRouter,
  ],
  controllers: [
    GetReferentielController,
    ListSnapshotsController,
    ListLabellisationsController,
    ImportReferentielController,
    ExportScoreComparisonController,
    ReferentielsScoringController,
    DownloadDocumentsMesureController,
  ],
})
export class ReferentielsModule {}
