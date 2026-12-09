import { getServerConfig } from '@/server/platform/config';
import { createDatabaseClient } from '@/server/platform/database';

import { InvestorService } from './application/investor-service';
import type { InvestorsDatabase } from './persistence/database';
import { KyselyInvestorUnitOfWork } from './persistence/unit-of-work';

export interface InvestorsApplication {
    close(): Promise<void>;
    service: InvestorService;
}

/** Composes investor registry reads against the active server database. */
export function createInvestorsApplication(databaseUrl?: string): InvestorsApplication {
    const config = getServerConfig();
    const database = createDatabaseClient<InvestorsDatabase>(databaseUrl ?? config.DATABASE_URL);

    return {
        close: () => database.destroy(),
        service: new InvestorService(new KyselyInvestorUnitOfWork(database)),
    };
}
