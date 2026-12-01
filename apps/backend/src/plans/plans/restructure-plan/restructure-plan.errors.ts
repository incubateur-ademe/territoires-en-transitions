export type RestructurePlanError =
  | 'PLAN_NOT_FOUND'
  | 'NOT_A_PLAN_REPRIS'
  | 'NOT_PROPOSED'
  | 'NOT_APPLIED'
  | 'PLAN_TOUCHED_SINCE_APPLY'
  | 'DATABASE_ERROR';
