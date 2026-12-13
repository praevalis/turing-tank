import type { InvestorDefinitionRepository } from '@/server/investors/domain/repositories';

import type {
    SessionInvestorDefinitionRepository,
    SessionRepository,
} from '../domain/repositories';

export interface SessionUnitOfWork {
    /**
     * Runs session work inside an authenticated transaction-scoped database context.
     *
     * @param userId Authenticated user identifier.
     * @param operation Repository operations to execute atomically.
     * @returns The value returned by the operation after commit.
     */
    run<Result>(
        userId: string,
        operation: (repositories: {
            investorDefinitions: InvestorDefinitionRepository;
            sessionInvestorDefinitions: SessionInvestorDefinitionRepository;
            sessions: SessionRepository;
        }) => Promise<Result>,
    ): Promise<Result>;
}
