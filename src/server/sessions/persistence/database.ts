import type { DatabaseConnection, DatabaseTransaction } from '@/server/platform/database';
import type { ApplicationDatabase } from '@/server/platform/database/schema';

/** Kysely table map for session persistence and verified pitch attachment. */
export type SessionsDatabase = ApplicationDatabase;

/** Database connection or transaction accepted by a session repository adapter. */
export type SessionsDatabaseExecutor =
    DatabaseConnection<SessionsDatabase> | DatabaseTransaction<SessionsDatabase>;
