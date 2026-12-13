import { runInAuthenticatedTransaction } from '@/server/platform/database';
import type { DatabaseConnection } from '@/server/platform/database';

import type { InvestorUnitOfWork } from '../application/investor-ports';
import type { InvestorDefinitionRepository } from '../domain/repositories';

import type { InvestorsDatabase } from './database';
import { KyselyInvestorDefinitionRepository } from './investor-definition-repository';

/** Composes investor registry reads over an authenticated transaction. */
export class KyselyInvestorUnitOfWork implements InvestorUnitOfWork {
    public constructor(private readonly database: DatabaseConnection<InvestorsDatabase>) {}

    /** Runs investor registry work in a transaction-scoped user context. */
    public async run<Result>(
        userId: string,
        operation: (repositories: { investors: InvestorDefinitionRepository }) => Promise<Result>,
    ): Promise<Result> {
        return runInAuthenticatedTransaction(this.database, userId, async (transaction) =>
            operation({ investors: new KyselyInvestorDefinitionRepository(transaction) }),
        );
    }
}
