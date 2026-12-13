export const sessionStatuses = ['active', 'intake', 'review'] as const;
export type SessionStatus = (typeof sessionStatuses)[number];

export const sessionEventActorTypes = ['founder', 'investor'] as const;
export type SessionEventActorType = (typeof sessionEventActorTypes)[number];

export const sessionExecutionRequestKinds = [
    'founder_response',
    'retry',
    'start_interaction',
] as const;
export type SessionExecutionRequestKind = (typeof sessionExecutionRequestKinds)[number];

export const sessionExecutionStatuses = [
    'awaiting_input',
    'completed',
    'failed',
    'paused',
    'queued',
    'running',
    'stale',
] as const;
export type SessionExecutionStatus = (typeof sessionExecutionStatuses)[number];

export const sessionExecutionCompletionReasons = ['decisions_reached', 'time_expired'] as const;
export type SessionExecutionCompletionReason = (typeof sessionExecutionCompletionReasons)[number];

export const sessionActiveTimerActions = ['pause', 'start'] as const;
export type SessionActiveTimerAction = (typeof sessionActiveTimerActions)[number];
