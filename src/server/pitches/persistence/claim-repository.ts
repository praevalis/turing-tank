import { randomUUID } from 'node:crypto';

import type { Selectable } from 'kysely';

import type { Claim } from '@/server/pitches/domain/entities';
import type { ClaimRepository } from '@/server/pitches/domain/repositories';

import type { PitchesDatabaseExecutor } from './database';
import type { ClaimsTable } from './tables';

type ClaimRow = Selectable<ClaimsTable>;

/** Persists founder claims through the pitch ownership path. */
export class KyselyClaimRepository implements ClaimRepository {
    private readonly database: PitchesDatabaseExecutor;

    public constructor(database: PitchesDatabaseExecutor) {
        this.database = database;
    }

    /**
     * Creates claims awaiting confirmation for a visible pitch.
     *
     * @param pitchId Pitch identifier.
     * @param claims Claims recognized from the pitch input.
     * @returns The number of persisted claims.
     */
    public async createMany(
        pitchId: string,
        claims: ReadonlyArray<{
            claimText: string;
            claimKind: Claim['claimKind'];
        }>,
    ): Promise<number> {
        if (claims.length === 0) {
            return 0;
        }

        const now = new Date();
        await this.database
            .withSchema('turing_app')
            .insertInto('claims')
            .values(
                claims.map(({ claimKind, claimText }) => ({
                    id: randomUUID(),
                    pitch_id: pitchId,
                    claim_kind: claimKind,
                    claim_text: claimText,
                    confirmation_status: 'pending' as const,
                    created_at: now,
                    updated_at: now,
                })),
            )
            .execute();

        return claims.length;
    }

    /**
     * Lists claims belonging to a visible pitch.
     *
     * @param pitchId Pitch identifier.
     * @returns Claims ordered from oldest to newest.
     */
    public async listByPitchId(pitchId: string): Promise<ReadonlyArray<Claim>> {
        const rows = await this.database
            .withSchema('turing_app')
            .selectFrom('claims')
            .selectAll()
            .where('pitch_id', '=', pitchId)
            .orderBy('created_at', 'asc')
            .execute();

        return rows.map(mapClaim);
    }
}

function mapClaim(row: ClaimRow): Claim {
    return {
        id: row.id,
        pitchId: row.pitch_id,
        claimKind: row.claim_kind,
        claimText: row.claim_text,
        confirmationStatus: row.confirmation_status,
        createdAt: row.created_at,
        updatedAt: row.updated_at,
    };
}
