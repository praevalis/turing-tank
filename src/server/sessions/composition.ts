import { getServerConfig } from '@/server/platform/config';
import { createDatabaseClient } from '@/server/platform/database';

import { SessionService } from './application/session-service';
import type { SessionsDatabase } from './persistence/database';
import { KyselySessionUnitOfWork } from './persistence/unit-of-work';

export interface SessionsApplication {
    close(): Promise<void>;
    service: SessionService;
}

/** Composes the session application against the active server database. */
export function createSessionsApplication(databaseUrl?: string): SessionsApplication {
    const config = getServerConfig();
    const database = createDatabaseClient<SessionsDatabase>(databaseUrl ?? config.DATABASE_URL);

    return {
        close: () => database.destroy(),
        service: new SessionService(new KyselySessionUnitOfWork(database)),
    };
}
