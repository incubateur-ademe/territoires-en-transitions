import { Injectable } from '@nestjs/common';
import { UnsafeServiceSecondArg } from '@tet/backend/utils/nest/service-second-arg.utils';
import { Result, success } from '@tet/backend/utils/result.type';
import { TransactionManager } from '@tet/backend/utils/transaction/transaction-manager.service';
import { DeleteUserError } from './delete-user.errors';
import { DeleteUserInput } from './delete-user.input';
import { DeleteUserRepository } from './delete-user.repository';
import { toAnonymizedEmail } from '@tet/backend/users/models/anonymized-email.rules';
import { toDeletionLogEntry } from './delete-user.rules';

@Injectable()
export class DeleteUserService {
  constructor(
    private readonly transactionManager: TransactionManager,
    private readonly deleteUserRepository: DeleteUserRepository
  ) {}

  async deleteUser(
    input: DeleteUserInput,
    { tx }: UnsafeServiceSecondArg = {}
  ): Promise<Result<void, DeleteUserError>> {
    return this.transactionManager.executeSingle<void, DeleteUserError>(
      async (transaction) => {
        const emailResult = await this.deleteUserRepository.lockUserEmail(
          input.userId,
          transaction
        );
        if (!emailResult.success) {
          return emailResult;
        }

        const anonymizedEmail = toAnonymizedEmail(input.userId);
        const isAlreadyErased = emailResult.data === anonymizedEmail;
        if (isAlreadyErased) {
          return success(undefined);
        }

        return this.deleteUserRepository.anonymizeUser(
          {
            userId: input.userId,
            previousEmail: emailResult.data,
            anonymizedEmail,
            ...toDeletionLogEntry(input),
          },
          transaction
        );
      },
      tx
    );
  }
}
