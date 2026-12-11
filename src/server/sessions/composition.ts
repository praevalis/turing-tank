import { PdfDeckTextExtractor } from '@/server/pitches/extraction/pdf-deck-text-extractor';
import { LlmClaimRecognizer } from '@/server/pitches/recognition/llm-claim-recognizer';
import { getServerConfig } from '@/server/platform/config';
import { createDatabaseClient } from '@/server/platform/database';
import { getModelGateway } from '@/server/platform/llm';
import { createObjectStorageApplication } from '@/server/platform/storage';

import { SessionIntakeService } from './application/session-intake-service';
import { SessionService } from './application/session-service';
import type { SessionsDatabase } from './persistence/database';
import { KyselySessionIntakeUnitOfWork } from './persistence/intake-unit-of-work';
import { KyselySessionUnitOfWork } from './persistence/session-unit-of-work';

export interface SessionsApplication {
    close(): Promise<void>;
    service: SessionService;
}

export interface SessionIntakeApplication {
    close(): Promise<void>;
    service: SessionIntakeService;
}

/** Composes normal session operations against the active server database. */
export function createSessionsApplication(databaseUrl?: string): SessionsApplication {
    const config = getServerConfig();
    const database = createDatabaseClient<SessionsDatabase>(databaseUrl ?? config.DATABASE_URL);

    return {
        close: () => database.destroy(),
        service: new SessionService(
            new KyselySessionUnitOfWork(database),
            BigInt(config.SESSION_ACTIVE_BUDGET_SECONDS * 1000),
        ),
    };
}

/** Composes session-owned pitch intake against the active server database and object storage. */
export function createSessionIntakeApplication(databaseUrl?: string): SessionIntakeApplication {
    const config = getServerConfig();
    const database = createDatabaseClient<SessionsDatabase>(databaseUrl ?? config.DATABASE_URL);
    const objectStorage = createObjectStorageApplication();

    return {
        close: async () => {
            await Promise.all([database.destroy(), objectStorage.close()]);
        },
        service: new SessionIntakeService(
            new KyselySessionIntakeUnitOfWork(database),
            objectStorage.storage,
            new PdfDeckTextExtractor(),
            new LlmClaimRecognizer(getModelGateway()),
        ),
    };
}
