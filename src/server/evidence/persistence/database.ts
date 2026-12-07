import type { DatabaseConnection, DatabaseTransaction } from '@/server/platform/database';
import type { ApplicationDatabase } from '@/server/platform/database/schema';

/** Kysely table map for evidence persistence. */
export type EvidenceDatabase = ApplicationDatabase;

/** Database connection or transaction accepted by an evidence repository adapter. */
export type EvidenceDatabaseExecutor =
    DatabaseConnection<EvidenceDatabase> | DatabaseTransaction<EvidenceDatabase>;
