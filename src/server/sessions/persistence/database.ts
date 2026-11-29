import type { PitchesTable } from '@/server/pitches/persistence/tables';
import type { DatabaseConnection, DatabaseTransaction } from '@/server/platform/database';

import type { SessionsTable } from './tables';

/** Kysely table map for session persistence and verified pitch attachment. */
export interface SessionsDatabase {
    pitches: PitchesTable;
    sessions: SessionsTable;
}

/** Database connection or transaction accepted by a session repository adapter. */
export type SessionsDatabaseExecutor =
    DatabaseConnection<SessionsDatabase> | DatabaseTransaction<SessionsDatabase>;
