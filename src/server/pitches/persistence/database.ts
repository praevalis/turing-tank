import type { DatabaseConnection, DatabaseTransaction } from '@/server/platform/database';
import type { ApplicationDatabase } from '@/server/platform/database/schema';

/** Kysely table map for pitch persistence. */
export type PitchesDatabase = ApplicationDatabase;

/** Database connection or transaction accepted by a pitch repository adapter. */
export type PitchesDatabaseExecutor =
    DatabaseConnection<PitchesDatabase> | DatabaseTransaction<PitchesDatabase>;
