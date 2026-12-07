import type { Generated } from 'kysely';

import type { EvidenceKind, EvidenceRelationshipKind } from '@/server/evidence/domain/enums';

export interface SourcesTable {
    id: string;
    source_url: string;
    title: string;
    publisher: string;
    retrieved_at: Date;
    content_checksum: string;
    created_at: Generated<Date>;
}

export interface EvidenceItemsTable {
    id: string;
    session_id: string;
    source_id: string;
    statement: string;
    evidence_kind: EvidenceKind;
    created_at: Generated<Date>;
}

export interface EvidenceClaimsTable {
    id: string;
    evidence_item_id: string;
    claim_id: string;
    relationship_kind: EvidenceRelationshipKind;
    created_at: Generated<Date>;
}
