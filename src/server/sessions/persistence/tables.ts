import type { Generated } from 'kysely';

import type { InvestorPosition } from '@/server/investors/domain/enums';
import type {
    SessionEventActorType,
    SessionExecutionCompletionReason,
    SessionExecutionRequestKind,
    SessionExecutionStatus,
    SessionStatus,
} from '@/server/sessions/domain/enums';

export interface SessionsTable {
    id: string;
    user_id: string;
    pitch_id: string | null;
    status: SessionStatus;
    active_duration_ms: string;
    active_budget_ms: string;
    active_timer_started_at: Date | null;
    revision: string;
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

export interface SessionEventsTable {
    id: string;
    session_id: string;
    actor_type: SessionEventActorType;
    actor_id: string;
    content: string | null;
    created_at: Generated<Date>;
}

export interface PositionChangesTable {
    id: string;
    session_event_id: string;
    previous_position: InvestorPosition;
    new_position: InvestorPosition;
    change_reason: string;
    created_at: Generated<Date>;
}

export interface DecisionsTable {
    id: string;
    session_event_id: string;
    outcome: InvestorPosition;
    rationale: string;
    created_at: Generated<Date>;
}

export interface SessionExecutionsTable {
    claim_expires_at: Date | null;
    claim_token: string | null;
    id: string;
    session_id: string;
    request_kind: SessionExecutionRequestKind;
    idempotency_key: string;
    request_digest: string;
    status: SessionExecutionStatus;
    completion_reason: SessionExecutionCompletionReason | null;
    error_code: string | null;
    last_event_id: string | null;
    revision: string;
    started_at: Date | null;
    completed_at: Date | null;
    created_at: Generated<Date>;
    updated_at: Generated<Date>;
}
