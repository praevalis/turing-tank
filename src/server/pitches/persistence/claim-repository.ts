import { randomUUID } from 'node:crypto';

import type { Selectable } from 'kysely';

import type { Claim, NewClaim } from '../domain/entities';
import type { ClaimRepository } from '../domain/repositories';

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
     * Creates an initially unverified claim for a visible pitch.
     *
     * @param input Validated claim values.
     * @returns The persisted claim.
     */
    public async create(input: NewClaim): Promise<Claim> {
        const now = new Date();
        const row = await this.database
            .withSchema('turing_app')
            .insertInto('claims')
            .values({
                claim_kind: input.claimKind,
                claim_text: input.claimText,
                created_at: now,
                id: randomUUID(),
                pitch_id: input.pitchId,
                updated_at: now,
                verification_status: 'unverified',
            })
            .returningAll()
            .executeTakeFirstOrThrow();

        return mapClaim(row);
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
        claimKind: row.claim_kind,
        claimText: row.claim_text,
        createdAt: row.created_at,
        id: row.id,
        pitchId: row.pitch_id,
        updatedAt: row.updated_at,
        verificationStatus: row.verification_status,
    };
}
