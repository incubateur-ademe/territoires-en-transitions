export type DeleteUserInput =
  | { userId: string; origin: 'self' }
  | { userId: string; origin: 'support'; requestedBy: string }
  | { userId: string; origin: 'inactivity' };
