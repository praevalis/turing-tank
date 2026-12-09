import type { InvestorPublicProfile } from '@/server/investors/application/investor-service';
import type { Session } from '@/server/sessions/domain/entities';

export interface SessionResponse {
    id: string;
    pitchId: string | null;
    activeDurationMs: string;
    status: Session['status'];
    startedAt: string | null;
    completedAt: string | null;
    createdAt: string;
    updatedAt: string;
}

/** Converts a session entity into the authenticated session API response shape. */
export function toSessionResponse(session: Session): SessionResponse {
    return {
        id: session.id,
        pitchId: session.pitchId,
        activeDurationMs: session.activeDurationMs.toString(),
        status: session.status,
        startedAt: session.startedAt?.toISOString() ?? null,
        completedAt: session.completedAt?.toISOString() ?? null,
        createdAt: session.createdAt.toISOString(),
        updatedAt: session.updatedAt.toISOString(),
    };
}

export interface SessionPanelResponse extends SessionResponse {
    investorPanel: ReadonlyArray<InvestorPublicProfile>;
}

/** Converts a session and its pinned investor panel into an API response. */
export function toSessionPanelResponse(result: {
    session: Session;
    investorPanel: ReadonlyArray<InvestorPublicProfile>;
}): SessionPanelResponse {
    return {
        ...toSessionResponse(result.session),
        investorPanel: result.investorPanel,
    };
}
