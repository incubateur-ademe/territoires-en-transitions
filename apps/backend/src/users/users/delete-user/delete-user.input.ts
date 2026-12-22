import { z } from 'zod';

export const deleteUserAsSupportInputSchema = z.object({
  userId: z.uuid().toLowerCase(),
});

export type DeleteUserAsSupportInput = z.infer<
  typeof deleteUserAsSupportInputSchema
>;

export type DeleteUserInput =
  | { userId: string; origin: 'self' }
  | { userId: string; origin: 'support'; requestedBy: string }
  | { userId: string; origin: 'inactivity' };
