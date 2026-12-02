import { Module } from '@nestjs/common';
import { CombineLeviersGesController } from './combine-leviers-ges.controller';
import { CombineLeviersGesService } from './combine-leviers-ges.service';
import { EstimateLevierGesController } from './estimate-levier-ges.controller';
import { EstimateLevierGesService } from './estimate-levier-ges.service';
import { leviersGesCombinerProvider } from './leviers-ges-combiner.provider';
import { leviersGesEstimatorProvider } from './leviers-ges-estimator.provider';
import { leviersGesSolverProvider } from './leviers-ges-solver.provider';
import { SolveLevierGesController } from './solve-levier-ges.controller';
import { SolveLevierGesService } from './solve-levier-ges.service';

@Module({
  providers: [
    leviersGesEstimatorProvider,
    leviersGesSolverProvider,
    leviersGesCombinerProvider,
    EstimateLevierGesService,
    SolveLevierGesService,
    CombineLeviersGesService,
  ],
  controllers: [
    EstimateLevierGesController,
    SolveLevierGesController,
    CombineLeviersGesController,
  ],
})
export class PlanetModule {}
