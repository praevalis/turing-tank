import { createHash, randomUUID } from 'node:crypto';

import type { Pitch } from '@/server/pitches/domain/entities';
import { DeckMetadataMismatchError, PitchNotFoundError } from '@/server/pitches/domain/errors';
import type { DraftPitchUpdates } from '@/server/pitches/domain/repositories';
import type { ObjectStorage } from '@/server/platform/storage';

import type { Session } from '../domain/entities';
import { SessionNotFoundError } from '../domain/errors';
import { assertDraftSession, assertNewDraftSession } from '../domain/lifecycle';
import type { SessionIntakeUnitOfWork, SessionRepository } from '../domain/repositories';

export interface SessionPitchDraft {
    pitch: Pitch;
    session: Session;
}

/** Coordinates session-owned draft pitch intake over one database transaction. */
export class SessionIntakeService {
    public constructor(
        private readonly unitOfWork: SessionIntakeUnitOfWork,
        private readonly storage: ObjectStorage,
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
    ): Promise<SessionPitchDraft> {
        return this.unitOfWork.run(userId, async ({ pitches, sessions }) => {
            const session = await this.findSession(sessions, sessionId);
            assertNewDraftSession(session);
            const pitch = await pitches.create(userId, textInput, null, null, null);

            const attachedSession = await sessions.attachDraftPitch(sessionId, pitch.id);
            if (attachedSession === undefined) {
                throw new SessionNotFoundError();
            }

            return { pitch, session: attachedSession };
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
    ): Promise<SessionPitchDraft> {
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

            return await this.unitOfWork.run(userId, async ({ pitches, sessions }) => {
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
    ): Promise<SessionPitchDraft> {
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
}
