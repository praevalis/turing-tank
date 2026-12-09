import type {
    EvidenceClaimsTable,
    EvidenceItemsTable,
    SourcesTable,
} from '@/server/evidence/persistence/tables';
import type { InvestorDefinitionsTable } from '@/server/investors/persistence/tables';
import type { AssetsTable, ClaimsTable, PitchesTable } from '@/server/pitches/persistence/tables';
import type {
    SessionInvestorDefinitionsTable,
    SessionsTable,
} from '@/server/sessions/persistence/tables';

/** Shared application table map used by transactions spanning product modules. */
export interface ApplicationDatabase {
    assets: AssetsTable;
    claims: ClaimsTable;
    evidence_claims: EvidenceClaimsTable;
    evidence_items: EvidenceItemsTable;
    investor_definitions: InvestorDefinitionsTable;
    pitches: PitchesTable;
    session_investor_definitions: SessionInvestorDefinitionsTable;
    sessions: SessionsTable;
    sources: SourcesTable;
}
