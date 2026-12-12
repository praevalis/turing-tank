import type { InvestorDefinitionRepository } from '@/server/investors/domain/repositories';
import type { ClaimRepository, PitchRepository } from '@/server/pitches/domain/repositories';
import type {
    DecisionRepository,
    PositionChangeRepository,
    SessionEventRepository,
    SessionExecutionRepository,
    SessionInvestorDefinitionRepository,
    SessionRepository,
} from '@/server/sessions/domain/repositories';

/** Entity repositories composed by one graph-backed session interaction. */
export interface SessionInteractionRepositories {
    claims: ClaimRepository;
    decisions: DecisionRepository;
    events: SessionEventRepository;
    executions: SessionExecutionRepository;
    investorDefinitions: InvestorDefinitionRepository;
    pitches: PitchRepository;
    positionChanges: PositionChangeRepository;
    sessions: SessionRepository;
    sessionInvestorDefinitions: SessionInvestorDefinitionRepository;
}

/** Runs the cross-module interaction commit inside one authenticated transaction. */
export interface SessionInteractionUnitOfWork {
    /**
     * Runs entity repository operations atomically.
     *
     * @param userId Authenticated user identifier.
     * @param operation Entity repository operations to execute atomically.
     * @returns The operation result after commit.
     */
    run<Result>(
        userId: string,
        operation: (repositories: SessionInteractionRepositories) => Promise<Result>,
    ): Promise<Result>;
}
