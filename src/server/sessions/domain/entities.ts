import type { SessionStatus } from './enums';

export interface Session {
    id: string;
    userId: string;
    pitchId: string | null;
    status: SessionStatus;
    completedAt: Date | null;
    startedAt: Date | null;
    activeDurationMs: bigint;
    createdAt: Date;
    updatedAt: Date;
}

export interface SessionInvestorDefinition {
    id: string;
    sessionId: string;
    investorDefinitionId: string;
    createdAt: Date;
}
