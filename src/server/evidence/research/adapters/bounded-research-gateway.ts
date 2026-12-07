import type { Logger } from '@/server/platform/logging';
import type { LogFields } from '@/server/platform/logging/types';
import { getRequestContext } from '@/server/platform/request-context';

import {
    ResearchAttemptError,
    ResearchInternalFailureError,
    ResearchRequestInvalidError,
    ResearchUnavailableError,
} from '../errors';
import type { ResearchGateway } from '../ports/research-gateway';
import type { ResearchProvider } from '../ports/research-provider';
import type {
    ProviderResearchRequest,
    ResearchAttempt,
    ResearchGatewayOptions,
    ResearchRequest,
    ResearchResult,
    ResearchScope,
} from '../types';

/** Applies claim scope, retry policy, deadlines, failover, and safe attempt reporting. */
export class BoundedResearchGateway implements ResearchGateway {
    private readonly cooldowns = new Map<string, number>();

    public constructor(
        private readonly providers: ReadonlyArray<ResearchProvider>,
        private readonly options: ResearchGatewayOptions,
        private readonly logger: Pick<Logger, 'info' | 'warn'>,
    ) {}

    /**
     * Researches one confirmed claim within the configured execution boundary.
     *
     * @param request Confirmed claim and requested bounded research scope.
     * @returns Transient research candidates and safe provider attempt metadata.
     * @throws {ResearchRequestInvalidError} When the claim or scope exceeds configured limits.
     * @throws {ResearchUnavailableError} When retryable provider attempts do not succeed.
     * @throws {ResearchInternalFailureError} When the provider violates its expected error contract.
     */
    public async research(request: ResearchRequest): Promise<ResearchResult> {
        const normalizedRequest = validateRequest(request, this.options);
        const deadline = performance.now() + this.options.budget.totalTimeoutMs;
        const attempts: ResearchAttempt[] = [];

        for (const provider of this.providers) {
            if (attempts.length >= this.options.budget.maxAttempts) {
                break;
            }

            if ((this.cooldowns.get(provider.id) ?? 0) > Date.now()) {
                continue;
            }

            const startedAt = performance.now();

            if (startedAt >= deadline) {
                break;
            }

            let result: Awaited<ReturnType<ResearchProvider['lookup']>> | undefined;
            let failure: ResearchAttemptError | undefined;
            let outcome: ResearchAttempt['outcome'] = 'internal_failure';

            try {
                result = await this.runAttempt(
                    provider,
                    toProviderRequest(normalizedRequest),
                    Math.min(deadline, startedAt + this.options.budget.attemptTimeoutMs),
                );
                outcome = 'success';
            } catch (error: unknown) {
                if (error instanceof ResearchAttemptError) {
                    failure = error;
                    outcome = error.reason;
                }
            }

            const attempt: ResearchAttempt = {
                durationMs: performance.now() - startedAt,
                outcome,
                provider: provider.provider,
                providerId: provider.id,
                ...(result === undefined ? {} : { resultCount: result.candidates.length }),
            };
            attempts.push(attempt);
            this.logAttempt(attempt);

            if (outcome === 'internal_failure') {
                throw new ResearchInternalFailureError(attempts);
            }

            if (result !== undefined) {
                return {
                    attempts,
                    candidates: result.candidates,
                    claimId: normalizedRequest.claimId,
                    provider: provider.provider,
                    providerId: provider.id,
                };
            }

            if (failure?.reason === 'rejected') {
                break;
            }

            if (failure?.reason === 'rate_limited') {
                this.coolDown(provider.id, failure.retryAfterMs);
            }
        }

        throw new ResearchUnavailableError(attempts);
    }

    /** Prevents repeated calls to a provider during a server-local rate-limit window. */
    private coolDown(providerId: string, retryAfterMs: number | undefined): void {
        const delayMs = retryAfterMs ?? this.options.retryDelayMs;
        const currentDeadline = this.cooldowns.get(providerId) ?? 0;

        this.cooldowns.set(providerId, Math.max(currentDeadline, Date.now() + delayMs));
    }

    /** Bounds one provider request and response under the same cancellable deadline. */
    private async runAttempt(
        provider: ResearchProvider,
        request: ProviderResearchRequest,
        deadline: number,
    ): Promise<Awaited<ReturnType<ResearchProvider['lookup']>>> {
        const controller = new AbortController();
        let timer: ReturnType<typeof setTimeout> | undefined;

        if (performance.now() >= deadline) {
            throw new ResearchAttemptError('timeout');
        }

        const timeout = new Promise<never>((_, reject) => {
            timer = setTimeout(
                () => {
                    controller.abort();
                    reject(new ResearchAttemptError('timeout'));
                },
                Math.max(0, deadline - performance.now()),
            );
        });

        try {
            const result = await Promise.race([
                provider.lookup(request, controller.signal),
                timeout,
            ]);

            if (performance.now() >= deadline) {
                throw new ResearchAttemptError('timeout');
            }

            return result;
        } finally {
            clearTimeout(timer);
        }
    }

    /** Logs only provider attribution, timing, outcome, and result count. */
    private logAttempt(attempt: ResearchAttempt): void {
        const fields: LogFields = {
            duration_ms: attempt.durationMs,
            outcome: attempt.outcome,
            provider: attempt.provider,
            provider_id: attempt.providerId,
            request_id: getRequestContext()?.requestId,
            result_count: attempt.resultCount,
        };

        if (attempt.outcome === 'success') {
            this.logger.info('research_attempt_completed', 'Research lookup completed.', fields);
        } else {
            this.logger.warn('research_attempt_failed', 'Research lookup attempt failed.', fields);
        }
    }
}

function validateRequest(
    request: ResearchRequest,
    options: ResearchGatewayOptions,
): ResearchRequest {
    const claimId = request.claimId.trim();
    const claimText = request.claimText.trim();

    if (
        claimId.length === 0 ||
        claimText.length === 0 ||
        claimText.length > options.maxClaimCharacters ||
        !isValidScope(request.scope, options)
    ) {
        throw new ResearchRequestInvalidError();
    }

    return {
        claimId,
        claimText,
        scope: {
            excludeDomains: request.scope.excludeDomains.map((domain) => domain.trim()),
            includeDomains: request.scope.includeDomains.map((domain) => domain.trim()),
            maxContentCharacters: request.scope.maxContentCharacters,
            maxResults: request.scope.maxResults,
        },
    };
}

function isValidScope(scope: ResearchScope, options: ResearchGatewayOptions): boolean {
    return (
        Number.isInteger(scope.maxResults) &&
        scope.maxResults > 0 &&
        scope.maxResults <= options.maxResults &&
        Number.isInteger(scope.maxContentCharacters) &&
        scope.maxContentCharacters > 0 &&
        scope.maxContentCharacters <= options.maxContentCharacters &&
        scope.includeDomains.every(isValidDomain) &&
        scope.excludeDomains.every(isValidDomain)
    );
}

function isValidDomain(domain: string): boolean {
    return domain.length > 0 && domain.length <= 253 && !/\s/.test(domain);
}

function toProviderRequest(request: ResearchRequest): ProviderResearchRequest {
    return {
        excludeDomains: request.scope.excludeDomains,
        includeDomains: request.scope.includeDomains,
        maxContentCharacters: request.scope.maxContentCharacters,
        maxResults: request.scope.maxResults,
        query: request.claimText,
    };
}
