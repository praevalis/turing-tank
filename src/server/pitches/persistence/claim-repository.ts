import { randomUUID } from 'node:crypto';

import type { Selectable } from 'kysely';

import type { Claim } from '@/server/pitches/domain/entities';
import {
    ClaimNotFoundError,
    ClaimStateConflictError,
    NoAcceptedClaimsError,
} from '@/server/pitches/domain/errors';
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
                    superseded_by_claim_id: null,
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
            .orderBy('id', 'asc')
            .execute();

        return rows.map(mapClaim);
    }

    /**
     * Creates a pending successor while marking its pending predecessor rejected.
     *
     * @param pitchId Pitch identifier.
     * @param predecessorId Pending claim being corrected.
     * @param claimText Corrected claim text.
     * @returns The new pending successor claim.
     * @throws {ClaimNotFoundError} When the predecessor is not visible.
     * @throws {ClaimStateConflictError} When the predecessor is no longer current.
     */
    public async createSuccessor(
        pitchId: string,
        predecessorId: string,
        claimText: string,
    ): Promise<Claim> {
        const predecessor = await this.database
            .withSchema('turing_app')
            .selectFrom('claims')
            .selectAll()
            .where('id', '=', predecessorId)
            .where('pitch_id', '=', pitchId)
            .executeTakeFirst();
        if (predecessor === undefined) {
            throw new ClaimNotFoundError();
        }
        if (
            predecessor.confirmation_status !== 'pending' ||
            predecessor.superseded_by_claim_id !== null
        ) {
            throw new ClaimStateConflictError();
        }

        const successorId = randomUUID();
        const now = new Date();
        const successor = await this.database
            .withSchema('turing_app')
            .insertInto('claims')
            .values({
                id: successorId,
                pitch_id: pitchId,
                claim_kind: predecessor.claim_kind,
                claim_text: claimText,
                confirmation_status: 'pending',
                superseded_by_claim_id: null,
                created_at: now,
                updated_at: now,
            })
            .returningAll()
            .executeTakeFirstOrThrow();

        const updated = await this.database
            .withSchema('turing_app')
            .updateTable('claims')
            .set({
                confirmation_status: 'rejected',
                superseded_by_claim_id: successorId,
                updated_at: now,
            })
            .where('id', '=', predecessorId)
            .where('pitch_id', '=', pitchId)
            .where('confirmation_status', '=', 'pending')
            .where('superseded_by_claim_id', 'is', null)
            .returningAll()
            .executeTakeFirst();
        if (updated === undefined) {
            throw new ClaimStateConflictError();
        }

        return mapClaim(successor);
    }

    /**
     * Rejects a current pending claim without creating a successor.
     *
     * @param pitchId Pitch identifier.
     * @param claimId Pending claim being rejected.
     * @returns The rejected claim.
     * @throws {ClaimStateConflictError} When the claim is no longer current.
     */
    public async reject(pitchId: string, claimId: string): Promise<Claim> {
        const row = await this.database
            .withSchema('turing_app')
            .updateTable('claims')
            .set({ confirmation_status: 'rejected', updated_at: new Date() })
            .where('id', '=', claimId)
            .where('pitch_id', '=', pitchId)
            .where('confirmation_status', '=', 'pending')
            .where('superseded_by_claim_id', 'is', null)
            .returningAll()
            .executeTakeFirst();
        if (row === undefined) {
            throw new ClaimStateConflictError();
        }

        return mapClaim(row);
    }

    /**
     * Confirms all current claims in one transaction after ensuring at least one exists.
     *
     * @param pitchId Pitch identifier.
     * @returns The claim history after current claims are confirmed.
     * @throws {NoAcceptedClaimsError} When the pitch has no current accepted claims.
     */
    public async confirmCurrent(pitchId: string): Promise<ReadonlyArray<Claim>> {
        const rows = await this.database
            .withSchema('turing_app')
            .selectFrom('claims')
            .selectAll()
            .where('pitch_id', '=', pitchId)
            .forUpdate()
            .execute();
        const current = rows.filter(
            (row) => row.superseded_by_claim_id === null && row.confirmation_status !== 'rejected',
        );
        if (current.length === 0) {
            throw new NoAcceptedClaimsError();
        }

        await this.database
            .withSchema('turing_app')
            .updateTable('claims')
            .set({ confirmation_status: 'confirmed', updated_at: new Date() })
            .where('pitch_id', '=', pitchId)
            .where('confirmation_status', '=', 'pending')
            .where('superseded_by_claim_id', 'is', null)
            .execute();

        const confirmedRows = await this.database
            .withSchema('turing_app')
            .selectFrom('claims')
            .selectAll()
            .where('pitch_id', '=', pitchId)
            .orderBy('created_at', 'asc')
            .orderBy('id', 'asc')
            .execute();

        return confirmedRows.map(mapClaim);
    }
}

function mapClaim(row: ClaimRow): Claim {
    return {
        id: row.id,
        pitchId: row.pitch_id,
        claimKind: row.claim_kind,
        claimText: row.claim_text,
        confirmationStatus: row.confirmation_status,
        supersededByClaimId: row.superseded_by_claim_id,
        createdAt: row.created_at,
        updatedAt: row.updated_at,
    };
}
