import { createHash, randomUUID } from 'node:crypto';

import type { DeckTextExtractor } from '@/server/pitches/domain/deck-text-extractor';
import type { Asset, Claim, Pitch } from '@/server/pitches/domain/entities';
import type { ClaimKind } from '@/server/pitches/domain/enums';
import {
    DeckMetadataMismatchError,
    DeckTextEmptyError,
    PitchNotFoundError,
} from '@/server/pitches/domain/errors';
import type { PitchUnitOfWork } from '@/server/pitches/domain/repositories';
import type { ObjectStorage } from '@/server/platform/storage';

export interface PitchReview {
    asset: Asset | undefined;
    pitch: Pitch;
}

/** Coordinates pitch intake, private deck storage, and candidate text extraction. */
export class PitchIntakeService {
    public constructor(
        private readonly unitOfWork: PitchUnitOfWork,
        private readonly storage: ObjectStorage,
        private readonly extractor: DeckTextExtractor,
        private readonly storageProvider = 's3',
        private readonly keyPrefix = 'pitch-assets',
    ) {}

    /**
     * Creates a text-only draft pitch.
     *
     * @param userId Authenticated user identifier.
     * @param textInput Founder-provided pitch text.
     * @param fundraisingAmount Required fundraising amount.
     * @param fundraisingCurrency Currency for the fundraising amount.
     * @param fundraisingUse Intended use of the fundraising amount.
     * @returns The new draft pitch.
     */
    public createTextDraft(
        userId: string,
        textInput: string,
        fundraisingAmount: string,
        fundraisingCurrency: string,
        fundraisingUse: string,
        equityPercentage: string | null = null,
        valuationTerms: string | null = null,
    ): Promise<Pitch> {
        return this.unitOfWork.run(userId, ({ pitches }) =>
            pitches.create(
                userId,
                textInput,
                fundraisingAmount,
                fundraisingCurrency,
                fundraisingUse,
                undefined,
                equityPercentage,
                valuationTerms,
            ),
        );
    }

    /**
     * Uploads a deck, extracts candidate text, and creates a draft pitch.
     *
     * @param userId Authenticated user identifier.
     * @param fundraisingAmount Required fundraising amount.
     * @param fundraisingCurrency Currency for the fundraising amount.
     * @param fundraisingUse Intended use of the fundraising amount.
     * @param originalFilename Original filename supplied by the request boundary.
     * @param mediaType Media type supplied by the request boundary.
     * @param content Complete deck bytes supplied by the request boundary.
     * @returns The new draft pitch.
     * @throws {DeckMetadataMismatchError} When storage metadata differs from the upload.
     * @throws {DeckTextEmptyError} When extraction produces no readable text.
     */
    public async createDeckDraft(
        userId: string,
        fundraisingAmount: string,
        fundraisingCurrency: string,
        fundraisingUse: string,
        originalFilename: string,
        mediaType: string,
        content: Uint8Array,
        equityPercentage: string | null = null,
        valuationTerms: string | null = null,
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

            const extractedText = await this.extractor.extract(content, mediaType);
            if (extractedText.trim().length === 0) {
                throw new DeckTextEmptyError();
            }

            const pitch = await this.unitOfWork.run(userId, ({ pitches }) =>
                pitches.create(
                    userId,
                    extractedText,
                    fundraisingAmount,
                    fundraisingCurrency,
                    fundraisingUse,
                    {
                        byteSize: BigInt(content.byteLength),
                        checksum,
                        mediaType,
                        originalFilename,
                        storageKey,
                        storageProvider: this.storageProvider,
                        uploadStatus: 'ready',
                    },
                    equityPercentage,
                    valuationTerms,
                ),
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
     * @param textInput Corrected pitch text.
     * @param fundraisingAmount Required fundraising amount.
     * @param fundraisingCurrency Currency for the fundraising amount.
     * @param fundraisingUse Intended use of the fundraising amount.
     * @returns The updated pitch, or undefined when it is not visible.
     */
    public updateDraft(
        userId: string,
        pitchId: string,
        textInput: string | null,
        fundraisingAmount: string,
        fundraisingCurrency: string,
        fundraisingUse: string,
        equityPercentage: string | null = null,
        valuationTerms: string | null = null,
    ): Promise<Pitch | undefined> {
        return this.unitOfWork.run(userId, ({ pitches }) =>
            pitches.updateDraft(
                pitchId,
                textInput,
                fundraisingAmount,
                fundraisingCurrency,
                fundraisingUse,
                equityPercentage,
                valuationTerms,
            ),
        );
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
     * Captures a meaningful assertion for an authenticated founder's pitch.
     *
     * @param userId Authenticated user identifier.
     * @param pitchId Pitch identifier.
     * @param claimText Founder-provided assertion text.
     * @param claimKind Classification of the assertion.
     * @returns The newly captured, unverified claim.
     * @throws {PitchNotFoundError} When the pitch is not visible.
     */
    public createClaim(
        userId: string,
        pitchId: string,
        claimText: string,
        claimKind: ClaimKind,
    ): Promise<Claim> {
        return this.unitOfWork.run(userId, async ({ claims, pitches }) => {
            const pitch = await pitches.findById(pitchId);
            if (pitch === undefined) {
                throw new PitchNotFoundError();
            }

            return claims.create(pitch.id, claimText, claimKind);
        });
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
