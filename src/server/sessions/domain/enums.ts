export const sessionStatuses = ['active', 'intake', 'review'] as const;
export type SessionStatus = (typeof sessionStatuses)[number];
