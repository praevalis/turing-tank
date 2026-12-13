import { createHash, randomUUID } from 'node:crypto';

import type { ClaimRecognizer } from '@/server/pitches/domain/claim-recognizer';
import type { DeckTextExtractor } from '@/server/pitches/domain/deck-text-extractor';
import type { Asset, Pitch } from '@/server/pitches/domain/entities';
import {
    ClaimsNotRecognizedError,
    DeckMetadataMismatchError,
    DeckTextEmptyError,
    PitchNotFoundError,
    PitchStateConflictError,
} from '@/server/pitches/domain/errors';
import { assertPitchReadyForVerification } from '@/server/pitches/domain/lifecycle';
import type { DraftPitchUpdates } from '@/server/pitches/domain/repositories';
import type { ObjectStorage } from '@/server/platform/storage';

import type { Session } from '../domain/entities';
import { SessionNotFoundError } from '../domain/errors';
import {
    assertDraftSession,
    assertNewDraftSession,
    assertSessionCanSubmit,
} from '../domain/lifecycle';
import type { SessionRepository } from '../domain/repositories';

import type { SessionIntakeUnitOfWork } from './session-intake-ports';

/** Coordinates session-owned draft pitch intake over one database transaction. */
export class SessionIntakeService {
    public constructor(
        private readonly unitOfWork: SessionIntakeUnitOfWork,
        private readonly storage: ObjectStorage,
        private readonly extractor: DeckTextExtractor,
        private readonly claimRecognizer: ClaimRecognizer,
        private readonly storageProvider = 's3',
        private readonly keyPrefix = 'pitch-assets',
    ) {}

    /**
     * Creates and attaches a text-only draft pitch atomically with the session.
     *
     * @param userId Authenticated user identifier.
     * @param sessionId Intake session identifier.
     * @param textInput Founder-provided pitch text.
     * @returns The attached draft pitch and session.
     */
    public createTextDraft(
        userId: string,
        sessionId: string,
        textInput: string,
    ): Promise<{ pitch: Pitch; session: Session; sourceText: string }> {
        return this.unitOfWork.run(userId, async ({ pitches, sessions }) => {
            const session = await this.findSession(sessions, sessionId);
            assertNewDraftSession(session);
            const pitch = await pitches.create(userId, textInput, null, null, null);

            const attachedSession = await sessions.attachDraftPitch(sessionId, pitch.id);
            if (attachedSession === undefined) {
                throw new SessionNotFoundError();
            }

            return { pitch, session: attachedSession, sourceText: textInput };
        });
    }

    /**
     * Stores a deck and atomically creates and attaches its draft pitch.
     *
     * @param userId Authenticated user identifier.
     * @param sessionId Intake session identifier.
     * @param textInput Optional founder-provided pitch text.
     * @param originalFilename Original uploaded filename.
     * @param mediaType Uploaded media type.
     * @param content Complete uploaded deck bytes.
     * @returns The attached draft pitch and session.
     * @throws {DeckMetadataMismatchError} When storage metadata differs from the upload.
     */
    public async createDeckDraft(
        userId: string,
        sessionId: string,
        textInput: string | null,
        originalFilename: string,
        mediaType: string,
        content: Uint8Array,
    ): Promise<{ pitch: Pitch; session: Session; sourceText: string }> {
        const checksum = createHash('sha256').update(content).digest('hex');
        const storageKey = `${this.keyPrefix}/${randomUUID()}`;
        const metadata = await this.storage.putObject(storageKey, content, mediaType, {
            sha256: checksum,
        });

        let draft: { pitch: Pitch; session: Session };
        try {
            if (
                metadata.byteSize !== BigInt(content.byteLength) ||
                metadata.checksum !== checksum
            ) {
                throw new DeckMetadataMismatchError();
            }

            draft = await this.unitOfWork.run(userId, async ({ pitches, sessions }) => {
                const session = await this.findSession(sessions, sessionId);
                assertNewDraftSession(session);
                const pitch = await pitches.create(userId, textInput, null, null, null, {
                    byteSize: BigInt(content.byteLength),
                    checksum,
                    mediaType,
                    originalFilename,
                    storageKey,
                    storageProvider: this.storageProvider,
                    uploadStatus: 'ready',
                });

                const attachedSession = await sessions.attachDraftPitch(sessionId, pitch.id);
                if (attachedSession === undefined) {
                    throw new SessionNotFoundError();
                }

                return { pitch, session: attachedSession };
            });
        } catch (error: unknown) {
            await this.storage.deleteObject(storageKey);
            throw error;
        }

        const extractedText = await this.extractor.extract(content, mediaType);
        return {
            ...draft,
            sourceText: this.combineSourceText(textInput, extractedText),
        };
    }

    /**
     * Updates a draft pitch and its owning intake session in one transaction.
     *
     * @param userId Authenticated user identifier.
     * @param sessionId Intake session identifier.
     * @param updates Draft fields to change.
     * @returns The updated draft pitch and session.
     */
    public updateDraft(
        userId: string,
        sessionId: string,
        updates: DraftPitchUpdates,
    ): Promise<{ pitch: Pitch; session: Session }> {
        return this.unitOfWork.run(userId, async ({ pitches, sessions }) => {
            const session = await this.findSession(sessions, sessionId);
            assertDraftSession(session);

            const pitch = await pitches.updateDraft(session.pitchId, updates);
            if (pitch === undefined) {
                throw new PitchNotFoundError();
            }

            return { pitch, session };
        });
    }

    /**
     * Submits a complete draft pitch for founder review.
     *
     * @param userId Authenticated user identifier.
     * @param sessionId Intake session identifier.
     * @returns The pitch and session in review state.
     * @throws {SessionStateConflictError} When the session cannot submit its pitch.
     * @throws {PitchIncompleteError} When required pitch input is missing.
     * @throws {PitchNotFoundError} When the attached pitch is not visible.
     * @throws {ClaimsNotRecognizedError} When no meaningful claims are returned.
     */
    public submitDraft(
        userId: string,
        sessionId: string,
    ): Promise<{ pitch: Pitch; session: Session }> {
        return this.recognizeClaimsAndPersist(userId, sessionId);
    }

    /**
     * Confirms the current claims and atomically verifies the pitch and activates its session.
     *
     * @param userId Authenticated user identifier.
     * @param sessionId Review session identifier.
     * @returns The verified pitch and active session.
     * @throws {PitchStateConflictError} When the session is not in review or has no pitch.
     * @throws {PitchNotFoundError} When the attached pitch is not visible.
     * @throws {SessionNotFoundError} When the session cannot be activated.
     */
    public approveClaims(
        userId: string,
        sessionId: string,
    ): Promise<{ pitch: Pitch; session: Session }> {
        return this.unitOfWork.run(userId, async ({ claims, pitches, sessions }) => {
            const session = await this.findSession(sessions, sessionId);
            if (session.status === 'active' && session.pitchId !== null) {
                const pitch = await pitches.findById(session.pitchId);
                if (pitch === undefined) {
                    throw new PitchNotFoundError();
                }

                return { pitch, session };
            }
            if (session.status !== 'review' || session.pitchId === null) {
                throw new PitchStateConflictError();
            }

            const pitch = await pitches.findById(session.pitchId);
            if (pitch === undefined) {
                throw new PitchNotFoundError();
            }

            await claims.confirmCurrent(pitch.id);
            const verifiedPitch = await pitches.verify(pitch.id);
            if (verifiedPitch === undefined) {
                throw new PitchNotFoundError();
            }

            const activeSession = await sessions.activate(sessionId, pitch.id);
            if (activeSession === undefined) {
                throw new SessionNotFoundError();
            }

            return { pitch: verifiedPitch, session: activeSession };
        });
    }

    /**
     * Generates claims outside a transaction and commits them only if the draft is unchanged.
     *
     * @param userId Authenticated user identifier.
     * @param sessionId Intake session identifier.
     * @returns The pitch and session in review state.
     * @throws {PitchStateConflictError} When the draft changes during generation.
     * @throws {PitchIncompleteError} When required pitch input is missing.
     * @throws {PitchNotFoundError} When the attached pitch is not visible.
     * @throws {ClaimsNotRecognizedError} When no meaningful claims are returned.
     */
    private async recognizeClaimsAndPersist(
        userId: string,
        sessionId: string,
    ): Promise<{ pitch: Pitch; session: Session }> {
        const snapshot = await this.unitOfWork.run(
            userId,
            async ({ assets, pitches, sessions }) => {
                const session = await this.findSession(sessions, sessionId);
                assertSessionCanSubmit(session);

                const pitch = await pitches.findById(session.pitchId);
                if (pitch === undefined) {
                    throw new PitchNotFoundError();
                }

                if (session.status === 'review') {
                    return { pitch, session, status: 'review' as const };
                }

                assertPitchReadyForVerification(pitch);
                const asset =
                    pitch.deckAssetId === null
                        ? undefined
                        : await assets.findById(pitch.deckAssetId);

                return { asset, pitch, session, status: 'intake' as const };
            },
        );

        if (snapshot.status === 'review') {
            return snapshot;
        }

        const source = await this.resolveSource(snapshot.pitch, snapshot.asset);
        const recognizedClaims = await this.claimRecognizer.recognize(source);
        if (recognizedClaims.length === 0) {
            throw new ClaimsNotRecognizedError();
        }

        return this.unitOfWork.run(userId, async ({ claims, pitches, sessions }) => {
            const currentSession = await this.findSession(sessions, sessionId);
            assertSessionCanSubmit(currentSession);
            if (currentSession.status === 'review') {
                const currentPitch = await pitches.findById(currentSession.pitchId);
                if (currentPitch === undefined) {
                    throw new PitchNotFoundError();
                }

                return { pitch: currentPitch, session: currentSession };
            }

            const currentPitch = await pitches.findById(currentSession.pitchId);
            if (currentPitch === undefined) {
                throw new PitchNotFoundError();
            }
            if (currentPitch.updatedAt.getTime() !== snapshot.pitch.updatedAt.getTime()) {
                throw new PitchStateConflictError();
            }

            await claims.createMany(currentPitch.id, recognizedClaims);
            const reviewSession = await sessions.beginReview(sessionId);
            if (reviewSession === undefined) {
                throw new SessionNotFoundError();
            }

            return { pitch: currentPitch, session: reviewSession };
        });
    }

    /**
     * Reconstructs the transient source used by claim recognition.
     *
     * @param pitch Draft pitch containing founder text and deck metadata.
     * @param asset Stored deck metadata, when the pitch has a deck.
     * @returns Combined founder and extracted deck text.
     * @throws {DeckTextEmptyError} When the pitch has no usable source text.
     */
    private async resolveSource(pitch: Pitch, asset: Asset | undefined): Promise<string> {
        if (asset === undefined) {
            return this.combineSourceText(pitch.textInput, '');
        }

        const stored = await this.storage.getObject(asset.storageKey);
        const extractedText = await this.extractor.extract(stored.content, asset.mediaType);
        return this.combineSourceText(pitch.textInput, extractedText);
    }

    /**
     * Extracts the current session draft source without persisting the extracted body.
     *
     * @param userId Authenticated user identifier.
     * @param sessionId Intake session identifier.
     * @returns Founder text and, when present, extracted deck text.
     * @throws {DeckTextEmptyError} When the draft has no usable source text.
     */
    public async extractDraftSource(userId: string, sessionId: string): Promise<string> {
        const source = await this.unitOfWork.run(userId, async ({ assets, pitches, sessions }) => {
            const session = await this.findSession(sessions, sessionId);
            assertDraftSession(session);

            const pitch = await pitches.findById(session.pitchId);
            if (pitch === undefined) {
                throw new PitchNotFoundError();
            }

            const asset =
                pitch.deckAssetId === null ? undefined : await assets.findById(pitch.deckAssetId);
            return { asset, textInput: pitch.textInput };
        });

        if (source.asset === undefined) {
            return this.combineSourceText(source.textInput, '');
        }

        const stored = await this.storage.getObject(source.asset.storageKey);
        const extractedText = await this.extractor.extract(stored.content, source.asset.mediaType);
        return this.combineSourceText(source.textInput, extractedText);
    }

    /**
     * Finds a session visible inside the current authenticated transaction.
     *
     * @param sessions Session repository scoped to the current transaction.
     * @param sessionId Session identifier.
     * @returns The visible session.
     * @throws {SessionNotFoundError} When the session is not visible.
     */
    private async findSession(sessions: SessionRepository, sessionId: string): Promise<Session> {
        const session = await sessions.findById(sessionId);
        if (session === undefined) {
            throw new SessionNotFoundError();
        }

        return session;
    }

    private combineSourceText(textInput: string | null, extractedText: string): string {
        const sourceText = [textInput, extractedText]
            .filter((text): text is string => text !== null && text.trim().length > 0)
            .join('\n\n');
        if (sourceText.length === 0) {
            throw new DeckTextEmptyError();
        }

        return sourceText;
    }
}
