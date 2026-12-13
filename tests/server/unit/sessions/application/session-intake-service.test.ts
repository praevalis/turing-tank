import { describe, expect, it, vi } from 'vitest';

import type { DeckTextExtractor } from '@/server/pitches/domain/deck-text-extractor';
import type { Asset, Pitch } from '@/server/pitches/domain/entities';
import { DeckTextEmptyError, PitchIncompleteError } from '@/server/pitches/domain/errors';
import type {
    AssetRepository,
    ClaimRepository,
    PitchRepository,
} from '@/server/pitches/domain/repositories';
import type { ObjectMetadata, ObjectStorage, StoredObject } from '@/server/platform/storage';
import type { SessionIntakeUnitOfWork } from '@/server/sessions/application/session-intake-ports';
import { SessionIntakeService } from '@/server/sessions/application/session-intake-service';
import type { Session } from '@/server/sessions/domain/entities';
import { SessionStateConflictError } from '@/server/sessions/domain/errors';
import type { SessionRepository } from '@/server/sessions/domain/repositories';

describe('session intake service', () => {
    it('uses founder text directly without invoking deck extraction', async () => {
        const extractor = createExtractor('ignored');
        const service = createService({ extractor });

        const result = await service.createTextDraft('user-id', 'session-id', 'Founder pitch');

        expect(result.sourceText).toBe('Founder pitch');
        expect(extractor.extract).not.toHaveBeenCalled();
    });

    it('extracts deck text after the draft transaction commits', async () => {
        const events: string[] = [];
        const extractor = createExtractor('Deck claims');
        const service = createService({ events, extractor });

        const result = await service.createDeckDraft(
            'user-id',
            'session-id',
            'Founder context',
            'pitch-deck.pdf',
            'application/pdf',
            new TextEncoder().encode('deck bytes'),
        );

        expect(result.sourceText).toBe('Founder context\n\nDeck claims');
        expect(events).toEqual(['transaction', 'extract']);
    });

    it('keeps the persisted draft and asset when extraction fails', async () => {
        const storage = new MemoryObjectStorage();
        const extractor = createExtractorThatFails();
        const service = createService({ extractor, storage });

        await expect(
            service.createDeckDraft(
                'user-id',
                'session-id',
                null,
                'pitch-deck.pdf',
                'application/pdf',
                new TextEncoder().encode('deck bytes'),
            ),
        ).rejects.toBeInstanceOf(DeckTextEmptyError);

        expect(storage.objects).toHaveLength(1);
    });

    it('uses founder text when deck extraction produces no text', async () => {
        const extractor = createExtractor('');
        const service = createService({ extractor });

        const result = await service.createDeckDraft(
            'user-id',
            'session-id',
            'Founder context',
            'pitch-deck.pdf',
            'application/pdf',
            new TextEncoder().encode('image-only deck bytes'),
        );

        expect(result.sourceText).toBe('Founder context');
    });

    it('rejects an empty extraction when founder text is unavailable', async () => {
        const storage = new MemoryObjectStorage();
        const service = createService({ extractor: createExtractor(''), storage });

        await expect(
            service.createDeckDraft(
                'user-id',
                'session-id',
                null,
                'pitch-deck.pdf',
                'application/pdf',
                new TextEncoder().encode('image-only deck bytes'),
            ),
        ).rejects.toBeInstanceOf(DeckTextEmptyError);

        expect(storage.objects).toHaveLength(1);
    });

    it('retries extraction from the stored deck without persisting source text', async () => {
        const extractor = createExtractor('Deck claims');
        const service = createService({ attached: true, extractor });

        await expect(service.extractDraftSource('user-id', 'session-id')).resolves.toBe(
            'Founder context\n\nDeck claims',
        );
        expect(extractor.extract).toHaveBeenCalledOnce();
    });

    it('submits a complete draft and moves its session to review', async () => {
        const service = createService({
            attached: true,
            extractor: createExtractor('ignored'),
            ready: true,
        });

        const result = await service.submitDraft('user-id', 'session-id');

        expect(result.pitch.status).toBe('draft');
        expect(result.session.status).toBe('review');
    });

    it('rejects draft submission when required fundraising fields are missing', async () => {
        const service = createService({ attached: true, extractor: createExtractor('ignored') });

        await expect(service.submitDraft('user-id', 'session-id')).rejects.toBeInstanceOf(
            PitchIncompleteError,
        );
    });

    it('rejects draft submission when the session has no attached pitch', async () => {
        const service = createService({ extractor: createExtractor('ignored') });

        await expect(service.submitDraft('user-id', 'session-id')).rejects.toBeInstanceOf(
            SessionStateConflictError,
        );
    });
});

function createService(options: {
    attached?: boolean;
    events?: string[];
    extractor: DeckTextExtractor;
    ready?: boolean;
    storage?: MemoryObjectStorage;
}): SessionIntakeService {
    const pitch = createPitch(
        options.ready === true
            ? {
                  fundraisingAmount: '100000',
                  fundraisingCurrency: 'USD',
                  fundraisingUse: 'Hiring',
              }
            : {},
    );
    const session = createSession();
    const attachedSession = createSession({ pitchId: pitch.id });
    const reviewSession = createSession({ pitchId: pitch.id, status: 'review' });
    const asset = createAsset();
    const storage = options.storage ?? new MemoryObjectStorage();
    if (options.attached === true) {
        storage.seedObject(asset.storageKey, new TextEncoder().encode('stored deck bytes'));
    }
    const events = options.events ?? [];
    const pitches: PitchRepository = {
        create: vi.fn(async () => pitch),
        findById: vi.fn(async () => pitch),
        list: vi.fn(async () => [pitch]),
        replaceDeck: vi.fn(async () => pitch),
        updateDraft: vi.fn(async () => pitch),
        verify: vi.fn(async () => pitch),
    };
    const sessions: SessionRepository = {
        activate: vi.fn(async () => attachedSession),
        attachDraftPitch: vi.fn(async () => attachedSession),
        beginReview: vi.fn(async () => reviewSession),
        create: vi.fn(async () => session),
        findById: vi.fn(async () => (options.attached === true ? attachedSession : session)),
        findByIdForUpdate: vi.fn(async () => session),
        advanceRevision: vi.fn(async () => session),
        readActiveDuration: vi.fn(async () => session.activeDurationMs),
        updateActiveTimer: vi.fn(async () => session),
    };
    const assets: AssetRepository = {
        findById: vi.fn(async () => asset),
        updateUploadStatus: vi.fn(async () => asset),
    };
    const unitOfWork: SessionIntakeUnitOfWork = {
        run: async <Result>(
            _userId: string,
            operation: (repositories: {
                assets: AssetRepository;
                claims: ClaimRepository;
                pitches: PitchRepository;
                sessions: SessionRepository;
            }) => Promise<Result>,
        ): Promise<Result> => {
            const claims: ClaimRepository = {
                confirmCurrent: vi.fn(async () => []),
                createMany: vi.fn(async () => 1),
                createSuccessor: vi.fn(async () => {
                    throw new Error('Not implemented in this fixture.');
                }),
                listByPitchId: vi.fn(async () => []),
                reject: vi.fn(async () => {
                    throw new Error('Not implemented in this fixture.');
                }),
            };
            const result = await operation({ assets, claims, pitches, sessions });
            events.push('transaction');
            return result;
        },
    };

    const extractor = options.extractor;
    const extract = extractor.extract;
    extractor.extract = vi.fn(async (content, mediaType) => {
        events.push('extract');
        return extract(content, mediaType);
    });

    return new SessionIntakeService(unitOfWork, storage, extractor, {
        recognize: vi.fn(async () => [
            {
                claimKind: 'customer' as const,
                claimText: 'Independent clinics lose revenue to missed appointments.',
            },
        ]),
    });
}

function createExtractor(text: string): DeckTextExtractor {
    return {
        extract: vi.fn(async () => text),
        key: 'test',
    };
}

function createExtractorThatFails(): DeckTextExtractor {
    return {
        extract: vi.fn(async () => {
            throw new DeckTextEmptyError();
        }),
        key: 'test',
    };
}

function createSession(overrides: Partial<Session> = {}): Session {
    const now = new Date('2026-01-01T00:00:00.000Z');
    return {
        activeBudgetMs: BigInt(600_000),
        activeDurationMs: BigInt(0),
        activeTimerStartedAt: null,
        completedAt: null,
        createdAt: now,
        id: 'session-id',
        pitchId: null,
        revision: BigInt(0),
        startedAt: null,
        status: 'intake',
        updatedAt: now,
        userId: 'user-id',
        ...overrides,
    };
}

function createPitch(overrides: Partial<Pitch> = {}): Pitch {
    const now = new Date('2026-01-01T00:00:00.000Z');
    return {
        createdAt: now,
        deckAssetId: 'asset-id',
        equityPercentage: null,
        fundraisingAmount: null,
        fundraisingCurrency: null,
        fundraisingUse: null,
        id: 'pitch-id',
        status: 'draft',
        textInput: 'Founder context',
        updatedAt: now,
        userId: 'user-id',
        valuationTerms: null,
        ...overrides,
    };
}

function createAsset(): Asset {
    const now = new Date('2026-01-01T00:00:00.000Z');
    return {
        byteSize: BigInt(10),
        checksum: 'checksum',
        createdAt: now,
        id: 'asset-id',
        mediaType: 'application/pdf',
        originalFilename: 'pitch-deck.pdf',
        storageKey: 'pitch-assets/deck-id',
        storageProvider: 'test',
        updatedAt: now,
        uploadStatus: 'ready',
    };
}

class MemoryObjectStorage implements ObjectStorage {
    public readonly objects: string[] = [];
    private readonly content = new Map<string, Uint8Array>();

    public seedObject(key: string, content: Uint8Array): void {
        this.content.set(key, content);
    }

    public async putObject(
        key: string,
        content: Uint8Array,
        mediaType: string,
        metadata: Readonly<Record<string, string>> = {},
    ): Promise<ObjectMetadata> {
        this.objects.push(key);
        this.content.set(key, content);
        return {
            byteSize: BigInt(content.byteLength),
            checksum: metadata.sha256 ?? null,
            etag: null,
            key,
            mediaType,
            metadata,
        };
    }

    public async getObject(key: string): Promise<StoredObject> {
        const content = this.content.get(key);
        if (content === undefined) {
            throw new Error('Object not found.');
        }

        return {
            content,
            metadata: await this.statObject(key),
        };
    }

    public async statObject(key: string): Promise<ObjectMetadata> {
        const content = this.content.get(key);
        if (content === undefined) {
            throw new Error('Object not found.');
        }

        return {
            byteSize: BigInt(content.byteLength),
            checksum: null,
            etag: null,
            key,
            mediaType: 'application/pdf',
            metadata: {},
        };
    }

    public async deleteObject(key: string): Promise<void> {
        this.content.delete(key);
        const index = this.objects.indexOf(key);
        if (index >= 0) {
            this.objects.splice(index, 1);
        }
    }

    public async ping(): Promise<void> {}
}
