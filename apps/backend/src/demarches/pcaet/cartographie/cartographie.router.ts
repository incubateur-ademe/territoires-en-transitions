import { Injectable } from '@nestjs/common';
import { TrpcService } from '@tet/backend/utils/trpc/trpc.service';
import { DeleteAvancementPublicRouter } from './delete-avancement-public/delete-avancement-public.router';
import { GetCartographieAccessRouter } from './get-cartographie-access/get-cartographie-access.router';
import { ListCartographieLignesRouter } from './list-cartographie-lignes/list-cartographie-lignes.router';
import { ListHistoriqueAvancementPublicRouter } from './list-historique-avancement-public/list-historique-avancement-public.router';
import { UpsertAvancementPublicRouter } from './upsert-avancement-public/upsert-avancement-public.router';

@Injectable()
export class CartographieRouter {
  constructor(
    private readonly trpc: TrpcService,
    private readonly getCartographieAccessRouter: GetCartographieAccessRouter,
    private readonly listCartographieLignesRouter: ListCartographieLignesRouter,
    private readonly upsertAvancementPublicRouter: UpsertAvancementPublicRouter,
    private readonly deleteAvancementPublicRouter: DeleteAvancementPublicRouter,
    private readonly listHistoriqueAvancementPublicRouter: ListHistoriqueAvancementPublicRouter
  ) {}

  router = this.trpc.mergeRouters(
    this.getCartographieAccessRouter.router,
    this.listCartographieLignesRouter.router,
    this.upsertAvancementPublicRouter.router,
    this.deleteAvancementPublicRouter.router,
    this.listHistoriqueAvancementPublicRouter.router
  );
}
