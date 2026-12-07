import type {
    EvidenceClaimsTable,
    EvidenceItemsTable,
    SourcesTable,
} from '@/server/evidence/persistence/tables';
import type { AssetsTable, ClaimsTable, PitchesTable } from '@/server/pitches/persistence/tables';
import type { SessionsTable } from '@/server/sessions/persistence/tables';

/** Shared application table map used by transactions spanning product modules. */
export interface ApplicationDatabase {
    assets: AssetsTable;
    claims: ClaimsTable;
    evidence_claims: EvidenceClaimsTable;
    evidence_items: EvidenceItemsTable;
    pitches: PitchesTable;
    sessions: SessionsTable;
    sources: SourcesTable;
}
