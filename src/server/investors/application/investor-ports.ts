import type { InvestorDefinitionRepository } from '../domain/repositories';

export interface InvestorUnitOfWork {
    /** Runs registry reads in an authenticated transaction context. */
    run<Result>(
        userId: string,
        operation: (repositories: { investors: InvestorDefinitionRepository }) => Promise<Result>,
    ): Promise<Result>;
}
