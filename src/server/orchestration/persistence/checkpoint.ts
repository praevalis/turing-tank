import { PostgresSaver } from '@langchain/langgraph-checkpoint-postgres';

/**
 * Opens the checkpointer against tables provisioned by database migrations.
 * @param databaseUrl Connection URL for the runtime role.
 * @returns The configured saver. Call its `end()` method to release the pool.
 */
export function createSessionCheckpointer(databaseUrl: string): PostgresSaver {
    return PostgresSaver.fromConnString(databaseUrl, {
        schema: 'turing_checkpoints',
    });
}
