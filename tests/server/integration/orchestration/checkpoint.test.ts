import { Annotation, END, START, StateGraph } from '@langchain/langgraph';
import { expect, it } from 'vitest';

import { createSessionCheckpointer } from '@/server/orchestration';
import { startTestDatabase, stopTestDatabase } from '@tests/fixtures/postgres';

it('persists and resumes a checkpoint using the migrated runtime role', async () => {
    const database = await startTestDatabase();
    try {
        const checkpointer = createSessionCheckpointer(database.applicationUrl);
        const state = Annotation.Root({ count: Annotation<number>() });
        const graph = new StateGraph(state)
            .addNode('increment', ({ count }) => ({ count: count + 1 }))
            .addEdge(START, 'increment')
            .addEdge('increment', END)
            .compile({ checkpointer });
        const config = { configurable: { thread_id: 'runtime-role-checkpoint' } };

        try {
            expect(await graph.invoke({ count: 1 }, config)).toEqual({ count: 2 });
        } finally {
            await checkpointer.end();
        }

        const reopened = createSessionCheckpointer(database.applicationUrl);
        try {
            const checkpoint = await reopened.getTuple(config);
            expect(checkpoint?.checkpoint.channel_values.count).toBe(2);
        } finally {
            await reopened.end();
        }
    } finally {
        await stopTestDatabase(database);
    }
}, 60_000);
