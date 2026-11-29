import { z } from 'zod';

import type { Session } from '@/server/sessions/domain/entities';

export const attachPitchRequestSchema = z.object({
    pitchId: z.uuid(),
});

export interface SessionResponse {
    activeDurationMs: string;
    completedAt: string | null;
    createdAt: string;
    id: string;
    pitchId: string | null;
    startedAt: string | null;
    status: Session['status'];
    updatedAt: string;
}

/** Converts a session entity into the authenticated session API response shape. */
export function toSessionResponse(session: Session): SessionResponse {
    return {
        activeDurationMs: session.activeDurationMs.toString(),
        completedAt: session.completedAt?.toISOString() ?? null,
        createdAt: session.createdAt.toISOString(),
        id: session.id,
        pitchId: session.pitchId,
        startedAt: session.startedAt?.toISOString() ?? null,
        status: session.status,
        updatedAt: session.updatedAt.toISOString(),
    };
}
