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
