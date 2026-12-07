import type { EvidenceKind, EvidenceRelationshipKind } from './enums';

export interface Source {
    id: string;
    sourceUrl: string;
    title: string;
    publisher: string;
    retrievedAt: Date;
    contentChecksum: string;
    createdAt: Date;
}

export interface EvidenceItem {
    id: string;
    sessionId: string;
    sourceId: string;
    statement: string;
    evidenceKind: EvidenceKind;
    createdAt: Date;
}

export interface EvidenceClaim {
    id: string;
    evidenceItemId: string;
    claimId: string;
    relationshipKind: EvidenceRelationshipKind;
    createdAt: Date;
}
