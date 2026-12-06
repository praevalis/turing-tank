import { describe, expect, it } from 'vitest';

import { getRequestContext, runWithRequestContext } from '@/server/platform/request-context';

describe('request context', () => {
    it('keeps context available through asynchronous work and clears it afterward', async () => {
        expect(getRequestContext()).toBeUndefined();

        await runWithRequestContext({ requestId: 'request-1' }, async () => {
            await Promise.resolve();
            expect(getRequestContext()).toEqual({ requestId: 'request-1' });
        });

        expect(getRequestContext()).toBeUndefined();
    });

    it('isolates nested contexts and restores the parent afterward', () => {
        runWithRequestContext({ requestId: 'outer' }, () => {
            expect(getRequestContext()?.requestId).toBe('outer');

            runWithRequestContext({ requestId: 'inner' }, () => {
                expect(getRequestContext()?.requestId).toBe('inner');
            });

            expect(getRequestContext()?.requestId).toBe('outer');
        });
    });
});
