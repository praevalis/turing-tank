import { afterEach, describe, expect, it, vi } from 'vitest';

import type {
    PitchRepositorySet,
    PitchUnitOfWork,
} from '@/server/pitches/application/pitch-intake-ports';
import { PitchIntakeService } from '@/server/pitches/application/pitch-intake-service';
import type { Claim, Pitch } from '@/server/pitches/domain/entities';
import { ClaimTextEmptyError, DeckMetadataMismatchError } from '@/server/pitches/domain/errors';
import type {
    AssetRepository,
    ClaimRepository,
    PitchRepository,
} from '@/server/pitches/domain/repositories';
import type { ObjectMetadata, ObjectStorage, StoredObject } from '@/server/platform/storage';

describe('pitch intake service', () => {
    let storage: MemoryObjectStorage | undefined;

    afterEach(() => {
        storage = undefined;
    });

    it('stores a deck without populating pitch text input', async () => {
        storage = new MemoryObjectStorage();
        const pitch = createPitch();
        const pitches = createPitchRepository(pitch);
        const service = new PitchIntakeService(createPitchUnitOfWork(pitches), storage);

        const result = await service.createDeckDraft(
            'user-id',
            null,
            'pitch-deck.pdf',
            'application/pdf',
            new TextEncoder().encode('deck bytes'),
        );

        expect(result).toEqual(pitch);
        expect(pitches.create).toHaveBeenCalledOnce();
        expect(result.textInput).toBeNull();
        expect(storage.objects).toHaveLength(1);
    });

    it('deletes the stored deck when metadata validation fails', async () => {
        storage = new MemoryObjectStorage(true);
        const pitch = createPitch();
        const pitches = createPitchRepository(pitch);
        const service = new PitchIntakeService(createPitchUnitOfWork(pitches), storage);

        await expect(
            service.createDeckDraft(
                'user-id',
                null,
                'pitch-deck.pdf',
                'application/pdf',
                new TextEncoder().encode('deck bytes'),
            ),
        ).rejects.toBeInstanceOf(DeckMetadataMismatchError);

        expect(pitches.create).not.toHaveBeenCalled();
        expect(storage.objects).toHaveLength(0);
    });

    it('lists claims through the authenticated pitch boundary', async () => {
        storage = new MemoryObjectStorage();
        const pitch = createPitch();
        const claim = createClaim();
        const pitches = createPitchRepository(pitch);
        const claims = createClaimRepository(claim);
        const service = new PitchIntakeService(createPitchUnitOfWork(pitches, claims), storage);

        await expect(service.listClaims('user-id', 'pitch-id')).resolves.toEqual([claim]);
        expect(claims.listByPitchId).toHaveBeenCalledWith('pitch-id');
    });

    it('creates a successor for a founder correction', async () => {
        storage = new MemoryObjectStorage();
        const pitch = createPitch();
        const claim = createClaim();
        const pitches = createPitchRepository(pitch);
        const claims = createClaimRepository(claim);
        const service = new PitchIntakeService(createPitchUnitOfWork(pitches, claims), storage);

        await expect(
            service.correctClaim('user-id', 'pitch-id', 'claim-id', 'A corrected assertion.'),
        ).resolves.toEqual(claim);
        expect(claims.createSuccessor).toHaveBeenCalledWith(
            'pitch-id',
            'claim-id',
            'A corrected assertion.',
        );
    });

    it('rejects a founder claim without creating a successor', async () => {
        storage = new MemoryObjectStorage();
        const pitch = createPitch();
        const claim = createClaim();
        const pitches = createPitchRepository(pitch);
        const claims = createClaimRepository(claim);
        const service = new PitchIntakeService(createPitchUnitOfWork(pitches, claims), storage);

        await expect(service.rejectClaim('user-id', 'pitch-id', 'claim-id')).resolves.toEqual(
            claim,
        );
        expect(claims.reject).toHaveBeenCalledWith('pitch-id', 'claim-id');
    });

    it('rejects an empty correction as invalid input', async () => {
        storage = new MemoryObjectStorage();
        const pitch = createPitch();
        const claim = createClaim();
        const pitches = createPitchRepository(pitch);
        const claims = createClaimRepository(claim);
        const service = new PitchIntakeService(createPitchUnitOfWork(pitches, claims), storage);

        await expect(
            service.correctClaim('user-id', 'pitch-id', 'claim-id', '   '),
        ).rejects.toBeInstanceOf(ClaimTextEmptyError);
        expect(claims.createSuccessor).not.toHaveBeenCalled();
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
        textInput: null,
        updatedAt: now,
        userId: 'user-id',
        valuationTerms: null,
    };
}

function createClaim(): Claim {
    const now = new Date('2026-01-01T00:00:00.000Z');
    return {
        claimKind: 'customer',
        claimText: 'Independent clinics lose revenue to missed appointments.',
        createdAt: now,
        id: 'claim-id',
        pitchId: 'pitch-id',
        confirmationStatus: 'pending',
        supersededByClaimId: null,
        updatedAt: now,
    };
}

function createPitchRepository(pitch: Pitch): PitchRepository {
    return {
        create: vi.fn(async () => pitch),
        findById: async () => pitch,
        list: async () => [pitch],
        replaceDeck: async () => pitch,
        updateDraft: async () => pitch,
        verify: async () => pitch,
    };
}

function createClaimRepository(claim: Claim): ClaimRepository {
    return {
        confirmCurrent: vi.fn(async () => [claim]),
        createMany: vi.fn(async () => 1),
        createSuccessor: vi.fn(async () => claim),
        listByPitchId: vi.fn(async () => [claim]),
        reject: vi.fn(async () => claim),
    };
}

function createPitchUnitOfWork(
    pitches: PitchRepository,
    claims: ClaimRepository = {
        confirmCurrent: async () => [],
        createMany: async () => 0,
        createSuccessor: async () => {
            throw new Error('Not implemented in this fixture.');
        },
        listByPitchId: async () => [],
        reject: async () => {
            throw new Error('Not implemented in this fixture.');
        },
    },
): PitchUnitOfWork {
    const assets: AssetRepository = {
        findById: async () => undefined,
        updateUploadStatus: async () => undefined,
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
