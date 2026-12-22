import { createErrorsEnum } from '@tet/backend/utils/trpc/trpc-error-handler';

const specificErrors = ['USER_NOT_FOUND'] as const;

export const DeleteUserErrorEnum = createErrorsEnum(specificErrors);
export type DeleteUserError = keyof typeof DeleteUserErrorEnum;
