import { describe, expect, it } from 'vitest';

import { SessionGraphResultStaleError, SessionTurnConflictError } from '@/server/orchestration';
import {
    assertConversationPrefix,
    assertCurrentInvestorTurn,
    assertGraphResultRevision,
} from '@/server/orchestration';

describe('live interaction invariants', () => {
    it('accepts a graph result from the authorized session revision', () => {
        expect(() =>
            assertGraphResultRevision(
                { sessionId: 'session-id', sessionRevision: '3' },
                'session-id',
                BigInt(3),
                BigInt(3),
            ),
        ).not.toThrow();
    });

    it('rejects a graph result from a different revision or session', () => {
        expect(() =>
            assertGraphResultRevision(
                { sessionId: 'session-id', sessionRevision: '2' },
                'session-id',
                BigInt(3),
                BigInt(3),
            ),
        ).toThrow(SessionGraphResultStaleError);
    });

    it('accepts conversation that preserves the persisted prefix', () => {
        expect(() =>
            assertConversationPrefix(
                [{ actor: 'founder', text: 'The company is growing.' }],
                [
                    { actor: 'founder', text: 'The company is growing.' },
                    {
                        actor: 'investor',
                        investorDefinitionId: 'investor-id',
                        investorKey: 'market-and-growth',
                        text: 'What is driving that growth?',
                    },
                ],
            ),
        ).not.toThrow();
    });

    it('rejects conversation that rewrites persisted history', () => {
        expect(() =>
            assertConversationPrefix(
                [{ actor: 'founder', text: 'The company is growing.' }],
                [{ actor: 'founder', text: 'The company is shrinking.' }],
            ),
        ).toThrow(SessionGraphResultStaleError);
    });

    it('requires a founder response to target the presented investor', () => {
        expect(() =>
            assertCurrentInvestorTurn(
                {
                    activeTurn: { investorDefinitionId: 'investor-id' },
                    phase: 'questioning',
                },
                'investor-id',
            ),
        ).not.toThrow();

        expect(() =>
            assertCurrentInvestorTurn(
                {
                    activeTurn: { investorDefinitionId: 'other-investor-id' },
                    phase: 'questioning',
                },
                'investor-id',
            ),
        ).toThrow(SessionTurnConflictError);
    });
});
