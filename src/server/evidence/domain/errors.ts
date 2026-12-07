import { TuringError } from '@/server/platform/errors';

export class EvidenceSessionNotFoundError extends TuringError {
    public constructor() {
        super('evidence_session_not_found', 'The evidence session could not be found.', {
            kind: 'missing_resource',
        });
    }
}

export class EvidenceClaimRelationshipConflictError extends TuringError {
    public constructor() {
        super(
            'evidence_claim_relationship_conflict',
            'The evidence item contains a duplicate claim relationship.',
            { kind: 'state_conflict' },
        );
    }
}

export class EvidenceClaimNotFoundError extends TuringError {
    public constructor() {
        super('evidence_claim_not_found', 'The evidence claim could not be found.', {
            kind: 'missing_resource',
        });
    }
}

export class EvidenceClaimNotConfirmedError extends TuringError {
    public constructor() {
        super(
            'evidence_claim_not_confirmed',
            'Evidence can only be accepted for a current confirmed claim.',
            { kind: 'state_conflict' },
        );
    }
}

export class EvidenceClaimSessionPitchConflictError extends TuringError {
    public constructor() {
        super(
            'evidence_claim_session_pitch_conflict',
            'The evidence claim does not belong to the session pitch.',
            { kind: 'state_conflict' },
        );
    }
}

export class EvidenceResearchResultInvalidError extends TuringError {
    public constructor() {
        super('evidence_research_result_invalid', 'The research result cannot be accepted.', {
            kind: 'invalid_input',
        });
    }
}
