import type { DatabaseConnection, DatabaseTransaction } from '@/server/platform/database';

import type { AssetsTable, ClaimsTable, PitchesTable } from './tables';

/** Kysely table map for pitch persistence. */
export interface PitchesDatabase {
    assets: AssetsTable;
    claims: ClaimsTable;
    pitches: PitchesTable;
}

/** Database connection or transaction accepted by a pitch repository adapter. */
export type PitchesDatabaseExecutor =
    DatabaseConnection<PitchesDatabase> | DatabaseTransaction<PitchesDatabase>;
