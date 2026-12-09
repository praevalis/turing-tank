import type { Generated } from 'kysely';

import type { SessionStatus } from '@/server/sessions/domain/enums';

export interface SessionsTable {
    id: string;
    user_id: string;
    pitch_id: string | null;
    status: SessionStatus;
    active_duration_ms: string;
    started_at: Date | null;
    completed_at: Date | null;
    created_at: Generated<Date>;
    updated_at: Generated<Date>;
}

export interface SessionInvestorDefinitionsTable {
    id: string;
    session_id: string;
    investor_definition_id: string;
    created_at: Generated<Date>;
}
