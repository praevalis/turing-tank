import { TuringError } from '@/server/platform/errors';

import type { ResearchAttempt, ResearchFailureReason } from './types';

export interface ResearchAttemptDetails {
    retryAfterMs?: number;
}

/** Known lookup failure with safe metadata and no upstream response body. */
export class ResearchAttemptError extends TuringError {
    public readonly retryAfterMs: number | undefined;

    public constructor(
        public readonly reason: ResearchFailureReason,
        details: ResearchAttemptDetails = {},
    ) {
        super(`research_attempt_${reason}`, 'The research lookup could not be completed.', {
            kind: 'internal_failure',
        });

        this.retryAfterMs = details.retryAfterMs;
    }
}

/** No research attempt completed successfully within the configured policy. */
export class ResearchUnavailableError extends TuringError {
    public constructor(public readonly attempts: ReadonlyArray<ResearchAttempt>) {
        super('research_unavailable', 'Research is temporarily unavailable. Please retry.', {
            kind: 'temporarily_unavailable',
        });
    }
}

/** Stops lookup after an unexpected internal fault without exposing private details. */
export class ResearchInternalFailureError extends TuringError {
    public constructor(public readonly attempts: ReadonlyArray<ResearchAttempt>) {
        super('research_internal_failure', 'Research could not be completed.', {
            kind: 'internal_failure',
        });
    }
}

/** Research input violates the claim or lookup scope boundary. */
export class ResearchRequestInvalidError extends TuringError {
    public constructor() {
        super('research_request_invalid', 'The research request is invalid.', {
            kind: 'invalid_input',
        });
    }
}

/** Research configuration is missing or invalid without exposing private values. */
export class ResearchConfigurationInvalidError extends TuringError {
    public constructor() {
        super('research_configuration_invalid', 'Research access is not configured correctly.', {
            kind: 'internal_failure',
        });
    }
}
