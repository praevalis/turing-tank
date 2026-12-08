import { getServerConfig } from '@/server/platform/config';
import { createDatabaseClient } from '@/server/platform/database';

import { EvidenceService } from './application/evidence-service';
import type { EvidenceDatabase } from './persistence/database';
import { KyselyEvidenceUnitOfWork } from './persistence/unit-of-work';
import { getResearchGateway } from './research';

export interface EvidenceApplication {
    close(): Promise<void>;
    service: EvidenceService;
}

/** Composes evidence research and acceptance against the active server database. */
export function createEvidenceApplication(databaseUrl?: string): EvidenceApplication {
    const config = getServerConfig();
    const database = createDatabaseClient<EvidenceDatabase>(databaseUrl ?? config.DATABASE_URL);
    const unitOfWork = new KyselyEvidenceUnitOfWork(database);

    return {
        close: () => database.destroy(),
        service: new EvidenceService(unitOfWork, getResearchGateway()),
    };
}
