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
