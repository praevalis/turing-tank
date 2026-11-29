import { afterEach, describe, expect, it, vi } from 'vitest';

import { PitchIntakeService } from '@/server/pitches/application/pitch-intake-service';
import type { DeckTextExtractor } from '@/server/pitches/domain/deck-text-extractor';
import type { Pitch } from '@/server/pitches/domain/entities';
import { DeckMetadataMismatchError } from '@/server/pitches/domain/errors';
import type {
    AssetRepository,
    ClaimRepository,
    PitchRepository,
    PitchRepositorySet,
    PitchUnitOfWork,
} from '@/server/pitches/domain/repositories';
import type { ObjectMetadata, ObjectStorage, StoredObject } from '@/server/platform/storage';

describe('pitch intake service', () => {
    let storage: MemoryObjectStorage | undefined;

    afterEach(() => {
        storage = undefined;
    });

    it('stores a deck, extracts candidate text, and creates a draft pitch', async () => {
        storage = new MemoryObjectStorage();
        const pitch = createPitch();
        const pitches = createPitchRepository(pitch);
        const extractor: DeckTextExtractor = {
            key: 'pdf-parse-2',
            extract: async () => 'Extracted candidate pitch text.',
        };
        const service = new PitchIntakeService(createPitchUnitOfWork(pitches), storage, extractor);

        const result = await service.createDeckDraft(
            'user-id',
            '250000',
            'USD',
            'Launch in three cities',
            'pitch-deck.pdf',
            'application/pdf',
            new TextEncoder().encode('deck bytes'),
        );

        expect(result).toEqual(pitch);
        expect(pitches.create).toHaveBeenCalledOnce();
        expect(storage.objects).toHaveLength(1);
    });

    it('deletes the stored deck when metadata validation fails', async () => {
        storage = new MemoryObjectStorage(true);
        const pitch = createPitch();
        const pitches = createPitchRepository(pitch);
        const extractor: DeckTextExtractor = {
            key: 'pdf-parse-2',
            extract: async () => 'Candidate text.',
        };
        const service = new PitchIntakeService(createPitchUnitOfWork(pitches), storage, extractor);

        await expect(
            service.createDeckDraft(
                'user-id',
                '250000',
                'USD',
                'Launch in three cities',
                'pitch-deck.pdf',
                'application/pdf',
                new TextEncoder().encode('deck bytes'),
            ),
        ).rejects.toBeInstanceOf(DeckMetadataMismatchError);

        expect(pitches.create).not.toHaveBeenCalled();
        expect(storage.objects).toHaveLength(0);
    });
});

function createPitch(): Pitch {
    const now = new Date('2026-01-01T00:00:00.000Z');
    return {
        createdAt: now,
        deckAssetId: 'asset-id',
        equityPercentage: null,
        fundraisingAmount: '250000',
        fundraisingCurrency: 'USD',
        fundraisingUse: 'Launch in three cities',
        id: 'pitch-id',
        status: 'draft',
        textInput: 'Extracted candidate pitch text.',
        updatedAt: now,
        userId: 'user-id',
        valuationTerms: null,
    };
}

function createPitchRepository(pitch: Pitch): PitchRepository {
    return {
        create: vi.fn(async () => pitch),
        findById: async () => pitch,
        list: async () => [pitch],
        updateDraft: async () => pitch,
        verify: async () => pitch,
    };
}

function createPitchUnitOfWork(pitches: PitchRepository): PitchUnitOfWork {
    const assets: AssetRepository = {
        findById: async () => undefined,
        updateUploadStatus: async () => undefined,
    };
    const claims: ClaimRepository = {
        create: async () => {
            throw new Error('The pitch intake test does not create claims.');
        },
        listByPitchId: async () => [],
    };
    const repositories: PitchRepositorySet = { assets, claims, pitches };

    return {
        run: async <Result>(
            _userId: string,
            operation: (repositories: PitchRepositorySet) => Promise<Result>,
        ): Promise<Result> => operation(repositories),
    };
}

class MemoryObjectStorage implements ObjectStorage {
    public readonly objects: string[] = [];
    private readonly content = new Map<string, Uint8Array>();

    public constructor(private readonly returnWrongChecksum = false) {}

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
            checksum: this.returnWrongChecksum ? 'wrong' : (metadata.sha256 ?? null),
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

        return { content, metadata: await this.statObject(key) };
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
            mediaType: null,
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
