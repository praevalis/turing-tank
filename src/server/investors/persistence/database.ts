import type { DatabaseConnection, DatabaseTransaction } from '@/server/platform/database';
import type { ApplicationDatabase } from '@/server/platform/database/schema';

/** Kysely table map for investor registry and session panel persistence. */
export type InvestorsDatabase = ApplicationDatabase;

/** Database connection or transaction accepted by investor repositories. */
export type InvestorsDatabaseExecutor =
    DatabaseConnection<InvestorsDatabase> | DatabaseTransaction<InvestorsDatabase>;
