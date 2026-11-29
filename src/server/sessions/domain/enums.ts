export const sessionStatuses = ['active', 'intake'] as const;
export type SessionStatus = (typeof sessionStatuses)[number];
