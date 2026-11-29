import { createHash, randomUUID } from 'node:crypto';

import type { DeckTextExtractor } from '@/server/pitches/domain/deck-text-extractor';
import type { Pitch } from '@/server/pitches/domain/entities';
import { DeckMetadataMismatchError, DeckTextEmptyError } from '@/server/pitches/domain/errors';
import type { PitchUnitOfWork } from '@/server/pitches/domain/repositories';
import type { ObjectStorage } from '@/server/platform/storage';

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
    ): Promise<Pitch> {
        return this.unitOfWork.run(userId, ({ pitches }) =>
            pitches.create(
                userId,
                textInput,
                fundraisingAmount,
                fundraisingCurrency,
                fundraisingUse,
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
    ): Promise<Pitch | undefined> {
        return this.unitOfWork.run(userId, ({ pitches }) =>
            pitches.updateDraft(
                pitchId,
                textInput,
                fundraisingAmount,
                fundraisingCurrency,
                fundraisingUse,
            ),
        );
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
