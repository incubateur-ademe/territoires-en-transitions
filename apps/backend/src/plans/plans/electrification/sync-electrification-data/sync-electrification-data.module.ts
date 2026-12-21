import { IndicateurReferenceExterneRepository } from '@tet/backend/indicateurs/indicateur/indicateur-reference-externe.repository';
import { Module } from '@nestjs/common';
import { ConfigurationModule } from '@tet/backend/utils/config/configuration.module';
import { DatabaseService } from '@tet/backend/utils/database/database.service';
import { ReadGristService } from '@tet/backend/utils/grist/read-grist.service';
import { ProgrammeDataRepository } from '../../publish-programme-data/programme-data.repository';
import { ElectrificationDataService } from '../publish-electrification-data/electrification-data.service';
import { PrepareElectrificationDataService } from '../publish-electrification-data/prepare-electrification-data.service';
import { ReadElectrificationGristService } from '../publish-electrification-data/sources/read-electrification-grist.service';
import { ReadElectrificationLaureatsService } from '../publish-electrification-data/sources/read-electrification-laureats.service';
import { ValidateElectrificationDataService } from '../publish-electrification-data/validate-electrification-data.service';
import { SyncElectrificationDataService } from './sync-electrification-data.service';

/** Module de maintenance, sans workers, serveur HTTP ni fournisseur IA. */
@Module({
  imports: [ConfigurationModule],
  providers: [
    DatabaseService,
    IndicateurReferenceExterneRepository,
    ReadGristService,
    ProgrammeDataRepository,
    ElectrificationDataService,
    PrepareElectrificationDataService,
    ReadElectrificationGristService,
    ReadElectrificationLaureatsService,
    ValidateElectrificationDataService,
    SyncElectrificationDataService,
  ],
})
export class SyncElectrificationDataModule {}
