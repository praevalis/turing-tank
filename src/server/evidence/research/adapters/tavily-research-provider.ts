import { createHash } from 'node:crypto';

import { z } from 'zod';

import { ResearchAttemptError } from '../errors';
import type { ResearchProvider } from '../ports/research-provider';
import type { ProviderResearchRequest, ProviderResearchResult, ResearchCandidate } from '../types';

const tavilyResponseSchema = z.object({
    results: z.array(
        z.object({
            content: z.string().trim().min(1),
            raw_content: z.string().nullish(),
            title: z.string().trim().min(1).max(500),
            url: z.url(),
        }),
    ),
});

/** Translates one Tavily Search request into the provider-neutral research contract. */
export class TavilyResearchProvider implements ResearchProvider {
    public readonly provider = 'tavily';

    public constructor(
        public readonly id: string,
        private readonly apiKey: string,
        private readonly fetcher: typeof fetch = fetch,
        private readonly clock: () => Date = () => new Date(),
    ) {}

    /**
     * Performs one Tavily lookup without retries or evidence persistence.
     *
     * @param request Bounded provider-neutral lookup parameters.
     * @param signal Cancellation covering transport and response-body consumption.
     * @returns Validated source-backed candidates with bounded transient content.
     * @throws {ResearchAttemptError} On normalized transport, protocol, or response failures.
     */
    public async lookup(
        request: ProviderResearchRequest,
        signal: AbortSignal,
    ): Promise<ProviderResearchResult> {
        let response: Response;

        try {
            response = await this.fetcher('https://api.tavily.com/search', {
                method: 'POST',
                headers: {
                    Authorization: `Bearer ${this.apiKey}`,
                    'Content-Type': 'application/json',
                },
                body: JSON.stringify({
                    exclude_domains: request.excludeDomains,
                    include_domains: request.includeDomains,
                    include_raw_content: true,
                    max_results: request.maxResults,
                    query: request.query,
                    search_depth: 'basic',
                    topic: 'general',
                }),
                signal,
            });
        } catch {
            throw new ResearchAttemptError(signal.aborted ? 'timeout' : 'unavailable');
        }

        if (!response.ok) {
            await this.rejectResponse(response);
        }

        const body = await this.readJsonBody(response, signal);
        const parsed = tavilyResponseSchema.safeParse(body);

        if (!parsed.success) {
            throw new ResearchAttemptError('invalid_response');
        }

        try {
            return {
                candidates: deduplicateCandidates(
                    parsed.data.results.map((result) =>
                        mapCandidate(result, request.maxContentCharacters, this.clock()),
                    ),
                ),
            };
        } catch {
            throw new ResearchAttemptError('invalid_response');
        }
    }

    /** Preserves HTTP classification while discarding any potentially private error body. */
    private async rejectResponse(response: Response): Promise<never> {
        let reason: 'rate_limited' | 'unavailable' | 'rejected' = 'rejected';
        let retryAfterMs: number | undefined;

        if (response.status === 429) {
            reason = 'rate_limited';
            retryAfterMs = parseRetryAfter(response.headers.get('retry-after'));
        } else if (response.status === 408 || response.status >= 500) {
            reason = 'unavailable';
        }

        try {
            await response.body?.cancel();
        } catch {
            // The status classification remains safe even when the error body cannot be discarded.
        }

        throw new ResearchAttemptError(reason, { retryAfterMs });
    }

    /** Sanitizes response-body I/O and JSON errors without exposing provider content. */
    private async readJsonBody(response: Response, signal: AbortSignal): Promise<unknown> {
        try {
            return await response.json();
        } catch {
            throw new ResearchAttemptError(signal.aborted ? 'timeout' : 'invalid_response');
        }
    }
}

function mapCandidate(
    result: {
        content: string;
        raw_content?: string | null | undefined;
        title: string;
        url: string;
    },
    maxContentCharacters: number,
    retrievedAt: Date,
): ResearchCandidate {
    const sourceUrl = normalizeUrl(result.url);
    const content = (result.raw_content?.trim() || result.content.trim()).slice(
        0,
        maxContentCharacters,
    );

    if (content.length === 0) {
        throw new Error('The Tavily result did not contain content.');
    }

    return {
        content,
        source: {
            contentChecksum: `sha256:${createHash('sha256').update(content).digest('hex')}`,
            publisher: getPublisher(sourceUrl),
            retrievedAt,
            sourceUrl,
            title: result.title.trim(),
        },
    };
}

function deduplicateCandidates(
    candidates: ReadonlyArray<ResearchCandidate>,
): ReadonlyArray<ResearchCandidate> {
    const seenUrls = new Set<string>();
    const unique: ResearchCandidate[] = [];

    for (const candidate of candidates) {
        if (seenUrls.has(candidate.source.sourceUrl)) {
            continue;
        }

        seenUrls.add(candidate.source.sourceUrl);
        unique.push(candidate);
    }

    return unique;
}

function normalizeUrl(value: string): string {
    const url = new URL(value);

    if (url.protocol !== 'http:' && url.protocol !== 'https:') {
        throw new Error('The Tavily result used an unsupported URL protocol.');
    }

    url.hash = '';
    return url.toString();
}

function getPublisher(sourceUrl: string): string {
    return new URL(sourceUrl).hostname.replace(/^www\./, '');
}

/** Accepts Retry-After seconds or HTTP dates without trusting malformed values. */
function parseRetryAfter(value: string | null): number | undefined {
    if (value === null || value.trim() === '') {
        return undefined;
    }

    const seconds = Number(value);

    if (!Number.isNaN(seconds)) {
        if (!Number.isFinite(seconds) || seconds < 0) {
            return undefined;
        }

        const delayMs = seconds * 1_000;
        return Number.isFinite(delayMs) ? delayMs : undefined;
    }

    const timestamp = Date.parse(value);
    return Number.isFinite(timestamp) ? Math.max(0, timestamp - Date.now()) : undefined;
}
