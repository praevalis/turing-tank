import { TuringError } from '@/server/platform/errors';

export class InvestorExecutionLimitError extends TuringError {
    public constructor(limit: 'model_steps' | 'tool_calls') {
        super(
            `investor_${limit}_limit_exceeded`,
            'Investor execution reached its configured limit.',
            { kind: 'temporarily_unavailable' },
        );
    }
}

export class InvestorExecutionConfigurationError extends TuringError {
    public constructor() {
        super(
            'investor_execution_configuration_invalid',
            'Investor execution is configured incorrectly.',
            { kind: 'invalid_input' },
        );
    }
}

export class InvestorKeyMismatchError extends TuringError {
    public constructor() {
        super(
            'investor_key_mismatch',
            'The investor does not match the pinned session definition.',
            { kind: 'state_conflict' },
        );
    }
}

export class InvestorProposalInvalidError extends TuringError {
    public constructor() {
        super('investor_proposal_invalid', 'The investor proposal could not be accepted.', {
            kind: 'invalid_input',
        });
    }
}

export class InvestorToolCallInvalidError extends TuringError {
    public constructor() {
        super('investor_tool_call_invalid', 'The investor tool call is invalid.', {
            kind: 'invalid_input',
        });
    }
}

export class InvestorToolNameConflictError extends TuringError {
    public constructor() {
        super('investor_tool_name_conflict', 'Investor tools must have distinct names.', {
            kind: 'invalid_input',
        });
    }
}
