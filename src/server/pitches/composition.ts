import { getServerConfig } from '@/server/platform/config';
import { createDatabaseClient } from '@/server/platform/database';
import { createObjectStorageApplication } from '@/server/platform/storage';

import { PitchIntakeService } from './application/pitch-intake-service';
import { PdfDeckTextExtractor } from './extraction/pdf-deck-text-extractor';
import type { PitchesDatabase } from './persistence/database';
import { KyselyPitchUnitOfWork } from './persistence/unit-of-work';

export interface PitchesApplication {
    service: PitchIntakeService;
    close(): Promise<void>;
}

/** Composes the pitch intake application against the active database and object storage. */
export function createPitchesApplication(databaseUrl?: string): PitchesApplication {
    const config = getServerConfig();
    const database = createDatabaseClient<PitchesDatabase>(databaseUrl ?? config.DATABASE_URL);
    const objectStorage = createObjectStorageApplication();

    return {
        close: async () => {
            await Promise.all([database.destroy(), objectStorage.close()]);
        },
        service: new PitchIntakeService(
            new KyselyPitchUnitOfWork(database),
            objectStorage.storage,
            new PdfDeckTextExtractor(),
        ),
    };
}
