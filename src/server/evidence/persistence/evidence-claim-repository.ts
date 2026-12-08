import { randomUUID } from 'node:crypto';

import type { Selectable } from 'kysely';

import type { EvidenceClaim } from '@/server/evidence/domain/entities';
import type { EvidenceRelationshipKind } from '@/server/evidence/domain/enums';
import {
    EvidenceClaimRelationshipConflictError,
    EvidenceClaimSessionPitchConflictError,
} from '@/server/evidence/domain/errors';
import type { EvidenceClaimRepository } from '@/server/evidence/domain/repositories';

import type { EvidenceDatabaseExecutor } from './database';
import type { EvidenceClaimsTable } from './tables';

type EvidenceClaimRow = Selectable<EvidenceClaimsTable>;

/** Persists relationships between evidence items and claims. */
export class KyselyEvidenceClaimRepository implements EvidenceClaimRepository {
    private readonly database: EvidenceDatabaseExecutor;

    public constructor(database: EvidenceDatabaseExecutor) {
        this.database = database;
    }

    /**
     * Persists one claim relationship for one evidence item.
     *
     * @param evidenceItemId Evidence item identifier.
     * @param claimId Claim identifier.
     * @param relationshipKind Relationship between the evidence and claim.
     * @returns The persisted claim relationship.
     */
    public async create(
        evidenceItemId: string,
        claimId: string,
        relationshipKind: EvidenceRelationshipKind,
    ): Promise<EvidenceClaim> {
        try {
            const row = await this.database
                .withSchema('turing_app')
                .insertInto('evidence_claims')
                .values({
                    id: randomUUID(),
                    evidence_item_id: evidenceItemId,
                    claim_id: claimId,
                    relationship_kind: relationshipKind,
                    created_at: new Date(),
                })
                .returningAll()
                .executeTakeFirstOrThrow();

            return mapEvidenceClaim(row);
        } catch (error: unknown) {
            throw mapEvidenceConstraintError(error);
        }
    }

    /**
     * Persists multiple claim relationships for one evidence item.
     *
     * @param evidenceItemId Evidence item identifier.
     * @param relationships Claim relationships to persist.
     * @returns The persisted claim relationships.
     * @throws {EvidenceClaimRelationshipConflictError} When a claim is repeated in the input.
     */
    public async createMany(
        evidenceItemId: string,
        relationships: ReadonlyArray<{
            claimId: string;
            relationshipKind: EvidenceRelationshipKind;
        }>,
    ): Promise<ReadonlyArray<EvidenceClaim>> {
        const claimIds = relationships.map(({ claimId }) => claimId);
        if (new Set(claimIds).size !== claimIds.length) {
            throw new EvidenceClaimRelationshipConflictError();
        }
        if (relationships.length === 0) {
            return [];
        }

        try {
            const rows = await this.database
                .withSchema('turing_app')
                .insertInto('evidence_claims')
                .values(
                    relationships.map(({ claimId, relationshipKind }) => ({
                        id: randomUUID(),
                        evidence_item_id: evidenceItemId,
                        claim_id: claimId,
                        relationship_kind: relationshipKind,
                        created_at: new Date(),
                    })),
                )
                .returningAll()
                .execute();

            return rows.map(mapEvidenceClaim);
        } catch (error: unknown) {
            throw mapEvidenceConstraintError(error);
        }
    }

    /**
     * Lists claim relationships for one evidence item.
     *
     * @param evidenceItemId Evidence item identifier.
     * @returns Claim relationships ordered by creation time.
     */
    public async listByEvidenceItemId(
        evidenceItemId: string,
        relationshipKind?: EvidenceRelationshipKind,
    ): Promise<ReadonlyArray<EvidenceClaim>> {
        let query = this.database
            .withSchema('turing_app')
            .selectFrom('evidence_claims')
            .selectAll()
            .where('evidence_item_id', '=', evidenceItemId);
        if (relationshipKind !== undefined) {
            query = query.where('relationship_kind', '=', relationshipKind);
        }

        const rows = await query.orderBy('created_at', 'asc').orderBy('id', 'asc').execute();

        return rows.map(mapEvidenceClaim);
    }

    /**
     * Lists relationships belonging to one claim.
     *
     * @param claimId Claim identifier.
     * @param relationshipKind Optional relationship filter.
     * @returns Claim relationships ordered by creation time.
     */
    public async listByClaimId(
        claimId: string,
        relationshipKind?: EvidenceRelationshipKind,
    ): Promise<ReadonlyArray<EvidenceClaim>> {
        let query = this.database
            .withSchema('turing_app')
            .selectFrom('evidence_claims')
            .selectAll()
            .where('claim_id', '=', claimId);
        if (relationshipKind !== undefined) {
            query = query.where('relationship_kind', '=', relationshipKind);
        }

        const rows = await query.orderBy('created_at', 'asc').orderBy('id', 'asc').execute();

        return rows.map(mapEvidenceClaim);
    }

    /**
     * Lists relationships for multiple evidence items.
     *
     * @param evidenceItemIds Evidence item identifiers.
     * @returns Relationships ordered by creation time and identifier.
     */
    public async listByEvidenceItemIds(
        evidenceItemIds: ReadonlyArray<string>,
    ): Promise<ReadonlyArray<EvidenceClaim>> {
        if (evidenceItemIds.length === 0) {
            return [];
        }

        const rows = await this.database
            .withSchema('turing_app')
            .selectFrom('evidence_claims')
            .selectAll()
            .where('evidence_item_id', 'in', evidenceItemIds)
            .orderBy('created_at', 'asc')
            .orderBy('id', 'asc')
            .execute();

        return rows.map(mapEvidenceClaim);
    }
}

function mapEvidenceClaim(row: EvidenceClaimRow): EvidenceClaim {
    return {
        claimId: row.claim_id,
        createdAt: row.created_at,
        evidenceItemId: row.evidence_item_id,
        id: row.id,
        relationshipKind: row.relationship_kind,
    };
}

function mapEvidenceConstraintError(error: unknown): unknown {
    if (
        isRecord(error) &&
        error.code === '23514' &&
        error.constraint === 'evidence_claims_session_pitch_match'
    ) {
        return new EvidenceClaimSessionPitchConflictError();
    }

    return error;
}

function isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === 'object' && value !== null;
}
