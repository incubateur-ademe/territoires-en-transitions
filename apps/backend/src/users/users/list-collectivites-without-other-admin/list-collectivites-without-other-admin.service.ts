import { Injectable } from '@nestjs/common';
import { DeleteUserService } from '@tet/backend/users/users/delete-user/delete-user.service';
import { ServiceSecondArg } from '@tet/backend/utils/nest/service-second-arg.utils';
import { failure, Result } from '@tet/backend/utils/result.type';
import {
  CommonError,
  CommonErrorEnum,
} from '@tet/backend/utils/trpc/common-errors';
import { ListCollectivitesWithoutOtherAdminInput } from './list-collectivites-without-other-admin.input';
import {
  CollectiviteWithoutOtherAdmin,
  ListCollectivitesWithoutOtherAdminRepository,
} from './list-collectivites-without-other-admin.repository';

@Injectable()
export class ListCollectivitesWithoutOtherAdminService {
  constructor(
    private readonly deleteUserService: DeleteUserService,
    private readonly repository: ListCollectivitesWithoutOtherAdminRepository
  ) {}

  async listCollectivitesWithoutOtherAdmin(
    { userId }: ListCollectivitesWithoutOtherAdminInput,
    { user }: ServiceSecondArg
  ): Promise<Result<CollectiviteWithoutOtherAdmin[], CommonError>> {
    const isAllowedToDelete =
      await this.deleteUserService.isAllowedToDeleteUsers({ user });
    if (!isAllowedToDelete) {
      return failure(CommonErrorEnum.UNAUTHORIZED);
    }

    return this.repository.listCollectivitesWithoutOtherAdmin(userId);
  }
}
