import { afterEach, describe, expect, it, vi } from 'vitest';

import { FailoverModelGateway } from '@/server/platform/llm/adapters/failover-model-gateway';
import { ModelAttemptError, ModelUnavailableError } from '@/server/platform/llm/errors';
import { runWithRequestContext } from '@/server/platform/request-context';
import {
    createModelClient,
    createModelLogger,
    gatewayOptions,
    modelAnswer,
    modelInvocation,
    modelRequest,
    modelResponse,
} from '@tests/fixtures/llm';

afterEach(() => {
    vi.restoreAllMocks();
    vi.useRealTimers();
});

describe('failover model gateway', () => {
    it('returns validated output with client attribution and usage', async () => {
        const client = createModelClient('primary');
        const gateway = new FailoverModelGateway([client], gatewayOptions, createModelLogger());

        const result = await gateway.invoke(modelInvocation);

        expect(result).toMatchObject({
            value: modelAnswer,
            usage: modelResponse.usage,
            clientId: 'primary',
            provider: 'example',
            model: 'example-model',
            attempts: [{ clientId: 'primary', outcome: 'success', usage: modelResponse.usage }],
        });
        expect(client.generate).toHaveBeenCalledWith(modelRequest, expect.any(AbortSignal));
    });

    it('returns provider-neutral tool calls from one bounded model step', async () => {
        const client = createModelClient('primary');
        client.capabilities.mockReturnValue({
            structuredOutput: true,
            streaming: false,
            toolCalling: true,
        });
        client.generateToolStep.mockResolvedValue({
            model: 'example-model',
            toolCalls: [{ id: 'call-1', name: 'lookup_claim', arguments: { claimId: 'claim-1' } }],
            usage: modelResponse.usage,
            value: undefined,
        });
        const gateway = new FailoverModelGateway([client], gatewayOptions, createModelLogger());
        const request = {
            ...modelInvocation,
            tools: [
                {
                    description: 'Looks up one claim.',
                    input: modelRequest.output,
                    name: 'lookup_claim',
                },
            ],
        };

        await expect(gateway.invokeToolStep(request)).resolves.toMatchObject({
            clientId: 'primary',
            toolCalls: [{ id: 'call-1', name: 'lookup_claim', arguments: { claimId: 'claim-1' } }],
            value: undefined,
        });
        expect(client.generateToolStep).toHaveBeenCalledWith(
            expect.objectContaining({ tools: request.tools }),
            expect.any(AbortSignal),
        );
    });

    it('skips clients without native tool calling and uses a compatible backup', async () => {
        const unsupported = createModelClient('unsupported');
        const backup = createModelClient('backup', 'backup-provider', 'backup-model');
        unsupported.capabilities.mockReturnValue({
            structuredOutput: true,
            streaming: false,
            toolCalling: false,
        });
        backup.capabilities.mockReturnValue({
            structuredOutput: true,
            streaming: false,
            toolCalling: true,
        });
        const gateway = new FailoverModelGateway(
            [unsupported, backup],
            { ...gatewayOptions, maxAttempts: 1 },
            createModelLogger(),
        );
        const request = {
            ...modelInvocation,
            tools: [
                {
                    description: 'Looks up one claim.',
                    input: modelRequest.output,
                    name: 'lookup_claim',
                },
            ],
        };

        await expect(gateway.invokeToolStep(request)).resolves.toMatchObject({
            clientId: 'backup',
            value: modelAnswer,
        });
        expect(unsupported.generateToolStep).not.toHaveBeenCalled();
        expect(backup.generateToolStep).toHaveBeenCalledTimes(1);
    });

    it('tries the next configured key and provider after a rate limit', async () => {
        const primary = createModelClient('primary');
        const backup = createModelClient('backup', 'backup-provider', 'backup-model');
        primary.generate.mockRejectedValue(
            new ModelAttemptError('rate_limited', { retryAfterMs: 5_000 }),
        );

        const gateway = new FailoverModelGateway(
            [primary, backup],
            gatewayOptions,
            createModelLogger(),
        );
        const result = await gateway.invoke(modelInvocation);

        expect(result).toMatchObject({
            clientId: 'backup',
            provider: 'backup-provider',
            model: 'backup-model',
        });
        expect(result.attempts.map(({ clientId, outcome }) => ({ clientId, outcome }))).toEqual([
            { clientId: 'primary', outcome: 'rate_limited' },
            { clientId: 'backup', outcome: 'success' },
        ]);
        expect(primary.generate).toHaveBeenCalledTimes(1);
        expect(backup.generate).toHaveBeenCalledTimes(1);
    });

    it('cools down only the rate-limited client across invocations and retries it after expiry', async () => {
        vi.useFakeTimers();
        const primary = createModelClient('primary');
        const backup = createModelClient('backup');
        primary.generate.mockRejectedValueOnce(
            new ModelAttemptError('rate_limited', { retryAfterMs: 5_000 }),
        );

        const gateway = new FailoverModelGateway(
            [primary, backup],
            gatewayOptions,
            createModelLogger(),
        );
        await gateway.invoke(modelInvocation);
        await vi.advanceTimersByTimeAsync(1_000);

        const duringCooldown = await gateway.invoke(modelInvocation);

        expect(duringCooldown.clientId).toBe('backup');
        expect(primary.generate).toHaveBeenCalledTimes(1);
        expect(backup.generate).toHaveBeenCalledTimes(2);

        await vi.advanceTimersByTimeAsync(4_000);

        await expect(gateway.invoke(modelInvocation)).resolves.toMatchObject({
            clientId: 'primary',
        });
        expect(primary.generate).toHaveBeenCalledTimes(2);
    });

    it('uses the configured cooldown when a rate limit has no retry hint', async () => {
        vi.useFakeTimers();
        const client = createModelClient('primary');
        client.generate.mockRejectedValueOnce(new ModelAttemptError('rate_limited'));

        const gateway = new FailoverModelGateway([client], gatewayOptions, createModelLogger());

        await expect(gateway.invoke(modelInvocation)).rejects.toBeInstanceOf(ModelUnavailableError);
        await expect(gateway.invoke(modelInvocation)).rejects.toMatchObject({ attempts: [] });

        await vi.advanceTimersByTimeAsync(gatewayOptions.rateLimitCooldownMs);

        await expect(gateway.invoke(modelInvocation)).resolves.toMatchObject({
            clientId: 'primary',
        });
        expect(client.generate).toHaveBeenCalledTimes(2);
    });

    it('falls back on transient failures and caller-rejected output while preserving usage', async () => {
        const unavailable = createModelClient('unavailable');
        const invalidOutput = createModelClient('invalid-output');
        const backup = createModelClient('backup');
        unavailable.generate.mockRejectedValue(new ModelAttemptError('unavailable'));
        invalidOutput.generate.mockResolvedValue({
            ...modelResponse,
            value: 'Private invalid output',
        });

        const parse = vi
            .fn<typeof modelInvocation.output.parse>()
            .mockImplementationOnce(() => {
                throw new Error('Private validation details');
            })
            .mockReturnValue(modelAnswer);
        const request = { ...modelInvocation, output: { ...modelRequest.output, parse } };
        const gateway = new FailoverModelGateway(
            [unavailable, invalidOutput, backup],
            gatewayOptions,
            createModelLogger(),
        );

        const result = await gateway.invoke(request);

        expect(result.clientId).toBe('backup');
        expect(result.attempts.map(({ outcome }) => outcome)).toEqual([
            'unavailable',
            'invalid_response',
            'success',
        ]);
        expect(result.attempts[1]?.usage).toEqual(modelResponse.usage);
    });

    it('bounds attempt count without repeating a client', async () => {
        const primary = createModelClient('primary');
        const backup = createModelClient('backup');
        primary.generate.mockRejectedValue(new ModelAttemptError('unavailable'));

        const gateway = new FailoverModelGateway(
            [primary, backup],
            { ...gatewayOptions, maxAttempts: 1 },
            createModelLogger(),
        );

        await expect(gateway.invoke(modelInvocation)).rejects.toMatchObject({
            code: 'model_unavailable',
            attempts: [{ clientId: 'primary', outcome: 'unavailable' }],
        });
        expect(primary.generate).toHaveBeenCalledTimes(1);
        expect(backup.generate).not.toHaveBeenCalled();
    });

    it('stops on provider rejection while retaining reported usage', async () => {
        const primary = createModelClient('primary');
        const backup = createModelClient('backup');
        primary.generate.mockRejectedValue(
            new ModelAttemptError('rejected', { usage: modelResponse.usage }),
        );

        const gateway = new FailoverModelGateway(
            [primary, backup],
            gatewayOptions,
            createModelLogger(),
        );

        await expect(gateway.invoke(modelInvocation)).rejects.toMatchObject({
            attempts: [{ clientId: 'primary', outcome: 'rejected', usage: modelResponse.usage }],
        });
        expect(backup.generate).not.toHaveBeenCalled();
    });

    it('skips clients that do not implement the requested capability without consuming attempts', async () => {
        const unsupported = createModelClient('unsupported');
        const backup = createModelClient('backup');
        unsupported.capabilities.mockReturnValue({
            structuredOutput: false,
            streaming: false,
            toolCalling: false,
        });

        const gateway = new FailoverModelGateway(
            [unsupported, backup],
            { ...gatewayOptions, maxAttempts: 1 },
            createModelLogger(),
        );

        await expect(gateway.invoke(modelInvocation)).resolves.toMatchObject({
            clientId: 'backup',
        });
        expect(unsupported.generate).not.toHaveBeenCalled();
    });

    it('aborts an overdue client call and proceeds to the next client', async () => {
        vi.useFakeTimers();
        const slow = createModelClient('slow');
        const backup = createModelClient('backup');
        let attemptSignal: AbortSignal | undefined;
        slow.generate.mockImplementation(async (_request, signal) => {
            attemptSignal = signal;
            return new Promise<never>(() => {});
        });

        const gateway = new FailoverModelGateway(
            [slow, backup],
            gatewayOptions,
            createModelLogger(),
        );
        const pending = gateway.invoke(modelInvocation);

        await vi.advanceTimersByTimeAsync(gatewayOptions.attemptTimeoutMs);
        const result = await pending;

        expect(attemptSignal?.aborted).toBe(true);
        expect(result.attempts.map(({ outcome }) => outcome)).toEqual(['timeout', 'success']);
        expect(vi.getTimerCount()).toBe(0);
    });

    it('applies one total deadline across client attempts', async () => {
        vi.useFakeTimers();
        const first = createModelClient('first');
        const second = createModelClient('second');
        const third = createModelClient('third');

        for (const client of [first, second, third]) {
            client.generate.mockImplementation(async () => new Promise<never>(() => {}));
        }

        const gateway = new FailoverModelGateway(
            [first, second, third],
            { ...gatewayOptions, totalTimeoutMs: 150 },
            createModelLogger(),
        );
        const pending = expect(gateway.invoke(modelInvocation)).rejects.toMatchObject({
            attempts: [{ outcome: 'timeout' }, { outcome: 'timeout' }],
        });

        await vi.advanceTimersByTimeAsync(150);
        await pending;

        expect(third.generate).not.toHaveBeenCalled();
        expect(vi.getTimerCount()).toBe(0);
    });

    it('logs client attribution and request context without exposing private inputs or failures', async () => {
        const primary = createModelClient('primary');
        const backup = createModelClient('backup');
        primary.generate.mockRejectedValue(new ModelAttemptError('unavailable'));
        const logger = createModelLogger();
        const gateway = new FailoverModelGateway([primary, backup], gatewayOptions, logger);

        await runWithRequestContext({ requestId: 'request-42' }, () =>
            gateway.invoke(modelInvocation),
        );

        expect(logger.info).toHaveBeenCalledWith(
            'model_attempt_completed',
            expect.any(String),
            expect.objectContaining({
                request_id: 'request-42',
                client_id: 'backup',
                provider: 'example',
            }),
        );
        const logs = JSON.stringify([logger.info.mock.calls, logger.warn.mock.calls]);

        expect(logs).not.toContain('Private founder material');
        expect(logs).not.toContain('A typed result');
        expect(logs).not.toContain('Private credential');
    });

    it('stops on unexpected client faults and reports a safe internal failure', async () => {
        const broken = createModelClient('broken');
        const backup = createModelClient('backup');
        const logger = createModelLogger();
        broken.generate.mockRejectedValue(new Error('Private credential in internal exception'));

        const gateway = new FailoverModelGateway([broken, backup], gatewayOptions, logger);

        await expect(gateway.invoke(modelInvocation)).rejects.toMatchObject({
            code: 'model_internal_failure',
            kind: 'internal_failure',
            attempts: [{ clientId: 'broken', outcome: 'internal_failure' }],
        });
        expect(backup.generate).not.toHaveBeenCalled();
        expect(JSON.stringify(logger.warn.mock.calls)).not.toContain('Private credential');
    });

    it('rejects a late client response before invoking the output validator', async () => {
        vi.useFakeTimers();
        let elapsedMs = 0;
        vi.spyOn(performance, 'now').mockImplementation(() => elapsedMs);
        const late = createModelClient('late');
        const backup = createModelClient('backup');
        const parse = vi.fn(modelInvocation.output.parse);
        late.generate.mockImplementation(async () => {
            elapsedMs = gatewayOptions.totalTimeoutMs + 1;
            return modelResponse;
        });
        const request = { ...modelInvocation, output: { ...modelInvocation.output, parse } };
        const gateway = new FailoverModelGateway(
            [late, backup],
            gatewayOptions,
            createModelLogger(),
        );

        await expect(gateway.invoke(request)).rejects.toMatchObject({
            attempts: [{ clientId: 'late', outcome: 'timeout', usage: modelResponse.usage }],
        });
        expect(parse).not.toHaveBeenCalled();
        expect(backup.generate).not.toHaveBeenCalled();
        expect(vi.getTimerCount()).toBe(0);
    });

    it('discards output that exceeds its validation budget and uses the remaining invocation budget', async () => {
        vi.useFakeTimers();
        let elapsedMs = 0;
        vi.spyOn(performance, 'now').mockImplementation(() => elapsedMs);
        const primary = createModelClient('primary');
        const backup = createModelClient('backup');
        const parse = vi.fn(modelInvocation.output.parse).mockImplementationOnce((value) => {
            elapsedMs = gatewayOptions.attemptTimeoutMs + 1;
            return modelInvocation.output.parse(value);
        });
        const request = { ...modelInvocation, output: { ...modelInvocation.output, parse } };
        const gateway = new FailoverModelGateway(
            [primary, backup],
            gatewayOptions,
            createModelLogger(),
        );

        const result = await gateway.invoke(request);

        expect(result.clientId).toBe('backup');
        expect(result.attempts).toMatchObject([
            { clientId: 'primary', outcome: 'timeout', usage: modelResponse.usage },
            { clientId: 'backup', outcome: 'success' },
        ]);
        expect(vi.getTimerCount()).toBe(0);
    });
});
