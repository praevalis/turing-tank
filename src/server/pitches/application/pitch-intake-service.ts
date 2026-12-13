import { createHash, randomUUID } from 'node:crypto';

import type { Asset, Claim, Pitch } from '@/server/pitches/domain/entities';
import {
    ClaimStateConflictError,
    ClaimTextEmptyError,
    DeckMetadataMismatchError,
    PitchNotFoundError,
} from '@/server/pitches/domain/errors';
import type { DraftPitchUpdates } from '@/server/pitches/domain/repositories';
import type { ObjectStorage } from '@/server/platform/storage';

import type { PitchUnitOfWork } from './pitch-intake-ports';

export interface PitchReview {
    asset: Asset | undefined;
    pitch: Pitch;
}

/** Coordinates draft pitch intake and private deck storage. */
export class PitchIntakeService {
    public constructor(
        private readonly unitOfWork: PitchUnitOfWork,
        private readonly storage: ObjectStorage,
        private readonly storageProvider = 's3',
        private readonly keyPrefix = 'pitch-assets',
    ) {}

    /**
     * Creates a text-only draft pitch.
     *
     * @param userId Authenticated user identifier.
     * @param textInput Founder-provided pitch text.
     * @returns The new draft pitch.
     */
    public createTextDraft(userId: string, textInput: string): Promise<Pitch> {
        return this.unitOfWork.run(userId, ({ pitches }) =>
            pitches.create(userId, textInput, null, null, null, undefined),
        );
    }

    /**
     * Uploads a deck and creates a draft pitch without processing its contents.
     *
     * @param userId Authenticated user identifier.
     * @param textInput Optional founder-provided pitch text.
     * @param originalFilename Original filename supplied by the request boundary.
     * @param mediaType Media type supplied by the request boundary.
     * @param content Complete deck bytes supplied by the request boundary.
     * @returns The new draft pitch.
     * @throws {DeckMetadataMismatchError} When storage metadata differs from the upload.
     */
    public async createDeckDraft(
        userId: string,
        textInput: string | null,
        originalFilename: string,
        mediaType: string,
        content: Uint8Array,
    ): Promise<Pitch> {
        const checksum = createHash('sha256').update(content).digest('hex');
        const storageKey = `${this.keyPrefix}/${randomUUID()}`;
        const metadata = await this.storage.putObject(storageKey, content, mediaType, {
            sha256: checksum,
        });
        try {
            if (
                metadata.byteSize !== BigInt(content.byteLength) ||
                metadata.checksum !== checksum
            ) {
                throw new DeckMetadataMismatchError();
            }

            const pitch = await this.unitOfWork.run(userId, ({ pitches }) =>
                pitches.create(userId, textInput, null, null, null, {
                    byteSize: BigInt(content.byteLength),
                    checksum,
                    mediaType,
                    originalFilename,
                    storageKey,
                    storageProvider: this.storageProvider,
                    uploadStatus: 'ready',
                }),
            );

            return pitch;
        } catch (error: unknown) {
            await this.storage.deleteObject(storageKey);
            throw error;
        }
    }

    /**
     * Updates a draft pitch before founder verification.
     *
     * @param userId Authenticated user identifier.
     * @param pitchId Pitch identifier.
     * @param updates Draft fields to change. Omitted values remain unchanged.
     * @returns The updated pitch, or undefined when it is not visible.
     */
    public updateDraft(
        userId: string,
        pitchId: string,
        updates: DraftPitchUpdates,
    ): Promise<Pitch | undefined> {
        return this.unitOfWork.run(userId, ({ pitches }) => pitches.updateDraft(pitchId, updates));
    }

    /**
     * Uploads and replaces the deck attached to a draft pitch.
     *
     * @param userId Authenticated user identifier.
     * @param pitchId Pitch identifier.
     * @param originalFilename Original filename supplied by the request boundary.
     * @param mediaType Media type supplied by the request boundary.
     * @param content Complete deck bytes supplied by the request boundary.
     * @returns The updated draft pitch.
     * @throws {DeckMetadataMismatchError} When storage metadata differs from the upload.
     * @throws {PitchNotFoundError} When the pitch is not visible.
     */
    public async replaceDeck(
        userId: string,
        pitchId: string,
        originalFilename: string,
        mediaType: string,
        content: Uint8Array,
    ): Promise<Pitch> {
        const current = await this.getReview(userId, pitchId);
        if (current === undefined) {
            throw new PitchNotFoundError();
        }

        const checksum = createHash('sha256').update(content).digest('hex');
        const storageKey = `${this.keyPrefix}/${randomUUID()}`;
        const metadata = await this.storage.putObject(storageKey, content, mediaType, {
            sha256: checksum,
        });
        let updatedPitch: Pitch | undefined;

        try {
            if (
                metadata.byteSize !== BigInt(content.byteLength) ||
                metadata.checksum !== checksum
            ) {
                throw new DeckMetadataMismatchError();
            }

            updatedPitch = await this.unitOfWork.run(userId, ({ pitches }) =>
                pitches.replaceDeck(pitchId, {
                    byteSize: BigInt(content.byteLength),
                    checksum,
                    mediaType,
                    originalFilename,
                    storageKey,
                    storageProvider: this.storageProvider,
                    uploadStatus: 'ready',
                }),
            );
            if (updatedPitch === undefined) {
                throw new PitchNotFoundError();
            }
        } catch (error: unknown) {
            await this.storage.deleteObject(storageKey);
            throw error;
        }

        if (current.asset !== undefined) {
            await this.storage.deleteObject(current.asset.storageKey);
        }

        if (updatedPitch === undefined) {
            throw new PitchNotFoundError();
        }

        return updatedPitch;
    }

    /**
     * Lists pitches visible to an authenticated founder.
     *
     * @param userId Authenticated user identifier.
     * @returns The founder's pitches ordered newest first.
     */
    public list(userId: string): Promise<ReadonlyArray<Pitch>> {
        return this.unitOfWork.run(userId, ({ pitches }) => pitches.list());
    }

    /**
     * Lists claims captured for an authenticated founder's pitch.
     *
     * @param userId Authenticated user identifier.
     * @param pitchId Pitch identifier.
     * @returns Claims ordered from oldest to newest.
     * @throws {PitchNotFoundError} When the pitch is not visible.
     */
    public listClaims(userId: string, pitchId: string): Promise<ReadonlyArray<Claim>> {
        return this.unitOfWork.run(userId, async ({ claims, pitches }) => {
            const pitch = await pitches.findById(pitchId);
            if (pitch === undefined) {
                throw new PitchNotFoundError();
            }

            return claims.listByPitchId(pitch.id);
        });
    }

    /**
     * Creates a corrected claim successor while preserving the original claim history.
     *
     * @param userId Authenticated user identifier.
     * @param pitchId Pitch identifier.
     * @param claimId Pending claim being corrected.
     * @param claimText Corrected claim text.
     * @returns The new pending successor claim.
     * @throws {ClaimTextEmptyError} When the corrected claim text is empty.
     * @throws {ClaimStateConflictError} When the pitch state is invalid.
     * @throws {PitchNotFoundError} When the pitch is not visible.
     */
    public async correctClaim(
        userId: string,
        pitchId: string,
        claimId: string,
        claimText: string,
    ): Promise<Claim> {
        if (claimText.trim().length === 0) {
            throw new ClaimTextEmptyError();
        }

        return this.unitOfWork.run(userId, async ({ claims, pitches }) => {
            const pitch = await pitches.findById(pitchId);
            if (pitch === undefined) {
                throw new PitchNotFoundError();
            }
            if (pitch.status !== 'draft') {
                throw new ClaimStateConflictError();
            }

            return claims.createSuccessor(pitch.id, claimId, claimText.trim());
        });
    }

    /**
     * Rejects a pending claim without creating a successor.
     *
     * @param userId Authenticated user identifier.
     * @param pitchId Pitch identifier.
     * @param claimId Pending claim being rejected.
     * @returns The rejected claim.
     * @throws {ClaimStateConflictError} When the claim or pitch cannot be changed.
     * @throws {PitchNotFoundError} When the pitch is not visible.
     */
    public rejectClaim(userId: string, pitchId: string, claimId: string): Promise<Claim> {
        return this.unitOfWork.run(userId, async ({ claims, pitches }) => {
            const pitch = await pitches.findById(pitchId);
            if (pitch === undefined) {
                throw new PitchNotFoundError();
            }
            if (pitch.status !== 'draft') {
                throw new ClaimStateConflictError();
            }

            return claims.reject(pitch.id, claimId);
        });
    }

    /**
     * Retrieves a pitch and its safe-to-project deck metadata for review.
     *
     * @param userId Authenticated user identifier.
     * @param pitchId Pitch identifier.
     * @returns Review data, or undefined when the pitch is not visible.
     */
    public getReview(userId: string, pitchId: string): Promise<PitchReview | undefined> {
        return this.unitOfWork.run(userId, async ({ assets, pitches }) => {
            const pitch = await pitches.findById(pitchId);
            if (pitch === undefined) {
                return undefined;
            }

            const asset =
                pitch.deckAssetId === null ? undefined : await assets.findById(pitch.deckAssetId);
            return { asset, pitch };
        });
    }

    /**
     * Retrieves a private deck for an authenticated pitch owner.
     *
     * @param userId Authenticated user identifier.
     * @param pitchId Pitch identifier.
     * @returns Deck bytes and safe response metadata.
     * @throws {PitchNotFoundError} When the pitch has no visible deck.
     */
    public async getDeck(
        userId: string,
        pitchId: string,
    ): Promise<{ content: Uint8Array; mediaType: string; originalFilename: string }> {
        const review = await this.getReview(userId, pitchId);
        if (review?.asset === undefined) {
            throw new PitchNotFoundError();
        }

        const stored = await this.storage.getObject(review.asset.storageKey);
        return {
            content: stored.content,
            mediaType: review.asset.mediaType,
            originalFilename: review.asset.originalFilename,
        };
    }

    /**
     * Verifies a draft pitch after founder review.
     *
     * @param userId Authenticated user identifier.
     * @param pitchId Pitch identifier.
     * @returns The verified pitch, or undefined when it is not visible.
     */
    public verify(userId: string, pitchId: string): Promise<Pitch | undefined> {
        return this.unitOfWork.run(userId, ({ pitches }) => pitches.verify(pitchId));
    }
}
