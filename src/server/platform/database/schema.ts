import type {
    EvidenceClaimsTable,
    EvidenceItemsTable,
    SourcesTable,
} from '@/server/evidence/persistence/tables';
import type { InvestorDefinitionsTable } from '@/server/investors/persistence/tables';
import type { AssetsTable, ClaimsTable, PitchesTable } from '@/server/pitches/persistence/tables';
import type {
    DecisionsTable,
    PositionChangesTable,
    SessionEventsTable,
    SessionExecutionsTable,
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
    decisions: DecisionsTable;
    position_changes: PositionChangesTable;
    session_events: SessionEventsTable;
    session_executions: SessionExecutionsTable;
    session_investor_definitions: SessionInvestorDefinitionsTable;
    sessions: SessionsTable;
    sources: SourcesTable;
}
