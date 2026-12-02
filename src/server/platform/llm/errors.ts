import { TuringError } from '@/server/platform/errors';

import type { ModelAttempt, ModelFailureDetails, ModelFailureReason, ModelUsage } from './types';

/** Known attempt failure with safe metadata and no upstream bodies or raw exceptions. */
export class ModelAttemptError extends TuringError {
    public readonly retryAfterMs: number | undefined;
    public readonly usage: ModelUsage | undefined;
    public readonly responseCleanupFailed: boolean | undefined;

    public constructor(
        public readonly reason: ModelFailureReason,
        details: ModelFailureDetails = {},
    ) {
        super(`model_attempt_${reason}`, 'The model request could not be completed.', {
            kind: 'internal_failure',
        });

        this.retryAfterMs = details.retryAfterMs;
        this.usage = details.usage;
        this.responseCleanupFailed = details.responseCleanupFailed;
    }
}

/** No configured client completed generation; attempt metadata remains internal to the server. */
export class ModelUnavailableError extends TuringError {
    public constructor(public readonly attempts: ReadonlyArray<ModelAttempt>) {
        super('model_unavailable', 'Model generation is temporarily unavailable. Please retry.', {
            kind: 'temporarily_unavailable',
        });
    }
}

/** Stops invocation after an unexpected internal fault without leaking private exception details. */
export class ModelInternalFailureError extends TuringError {
    public constructor(public readonly attempts: ReadonlyArray<ModelAttempt>) {
        super('model_internal_failure', 'Model generation could not be completed.', {
            kind: 'internal_failure',
        });
    }
}

/** Model configuration is missing or invalid, without exposing its private values. */
export class ModelConfigurationInvalidError extends TuringError {
    public constructor() {
        super('model_configuration_invalid', 'Model access is not configured correctly.', {
            kind: 'internal_failure',
        });
    }
}
