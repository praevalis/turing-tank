import type { InvestorPosition } from '@/server/investors/domain/enums';

import type {
    SessionEventActorType,
    SessionExecutionCompletionReason,
    SessionExecutionRequestKind,
    SessionExecutionStatus,
    SessionStatus,
} from './enums';

export interface Session {
    id: string;
    userId: string;
    pitchId: string | null;
    status: SessionStatus;
    completedAt: Date | null;
    startedAt: Date | null;
    activeDurationMs: bigint;
    activeBudgetMs: bigint;
    activeTimerStartedAt: Date | null;
    revision: bigint;
    createdAt: Date;
    updatedAt: Date;
}

export interface SessionInvestorDefinition {
    id: string;
    sessionId: string;
    investorDefinitionId: string;
    createdAt: Date;
}

export interface SessionEvent {
    id: string;
    sessionId: string;
    actorId: string;
    actorType: SessionEventActorType;
    content: string | null;
    createdAt: Date;
}

export interface PositionChange {
    id: string;
    sessionEventId: string;
    previousPosition: InvestorPosition;
    newPosition: InvestorPosition;
    changeReason: string;
    createdAt: Date;
}

export interface Decision {
    id: string;
    sessionEventId: string;
    outcome: InvestorPosition;
    rationale: string;
    createdAt: Date;
}

export interface SessionExecution {
    claimExpiresAt: Date | null;
    claimToken: string | null;
    id: string;
    revision: bigint;
    requestKind: SessionExecutionRequestKind;
    requestDigest: string;
    idempotencyKey: string;
    sessionId: string;
    lastEventId: string | null;
    completionReason: SessionExecutionCompletionReason | null;
    status: SessionExecutionStatus;
    errorCode: string | null;
    startedAt: Date | null;
    completedAt: Date | null;
    createdAt: Date;
    updatedAt: Date;
}
