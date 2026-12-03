import type { Asset, Claim, Pitch } from './entities';
import type { AssetUploadStatus } from './enums';

export interface PitchRepository {
    /**
     * Creates a draft pitch and, when supplied, its deck asset in one transaction.
     *
     * @param userId User identifier owning the pitch.
     * @param textInput Optional founder-provided pitch text.
     * @param fundraisingAmount Optional fundraising amount during draft intake.
     * @param fundraisingCurrency Optional currency for the fundraising amount.
     * @param fundraisingUse Optional intended use of the fundraising amount.
     * @param deckAsset Optional prepared deck metadata.
     * @returns The persisted pitch.
     */
    create(
        userId: string,
        textInput: string | null,
        fundraisingAmount: string | null,
        fundraisingCurrency: string | null,
        fundraisingUse: string | null,
        deckAsset?: Omit<Asset, 'createdAt' | 'id' | 'updatedAt'>,
        equityPercentage?: string | null,
        valuationTerms?: string | null,
    ): Promise<Pitch>;

    /**
     * Updates a draft pitch before founder verification.
     *
     * @param pitchId Pitch identifier.
     * @param updates Draft fields to change. Omitted values remain unchanged.
     * @returns The updated pitch, or undefined when it is not visible.
     */
    updateDraft(pitchId: string, updates: DraftPitchUpdates): Promise<Pitch | undefined>;

    /**
     * Replaces the private deck asset attached to a draft pitch.
     *
     * @param pitchId Pitch identifier.
     * @param deckAsset Prepared replacement deck metadata.
     * @returns The updated pitch, or undefined when it is not visible.
     */
    replaceDeck(
        pitchId: string,
        deckAsset: Omit<Asset, 'createdAt' | 'id' | 'updatedAt'>,
    ): Promise<Pitch | undefined>;

    /**
     * Marks a draft pitch as verified by its founder.
     *
     * @param pitchId Pitch identifier.
     * @returns The verified pitch, or undefined when it is not visible.
     */
    verify(pitchId: string): Promise<Pitch | undefined>;

    /**
     * Finds a pitch visible to the authenticated user.
     *
     * @param pitchId Pitch identifier.
     * @returns The pitch when it belongs to the current user.
     */
    findById(pitchId: string): Promise<Pitch | undefined>;

    /**
     * Lists pitches visible to the authenticated user.
     *
     * @returns The user's pitches ordered from newest to oldest.
     */
    list(): Promise<ReadonlyArray<Pitch>>;
}

export interface AssetRepository {
    /**
     * Finds deck metadata through the current user's pitch ownership path.
     *
     * @param assetId Asset identifier.
     * @returns The asset when it belongs to a visible pitch.
     */
    findById(assetId: string): Promise<Asset | undefined>;

    /**
     * Moves an asset through its upload lifecycle.
     *
     * @param assetId Asset identifier.
     * @param status Requested lifecycle state.
     * @returns The updated asset, or undefined when it is not visible.
     */
    updateUploadStatus(assetId: string, status: AssetUploadStatus): Promise<Asset | undefined>;
}

export interface DraftPitchUpdates {
    textInput?: string | null;
    fundraisingAmount?: string | null;
    fundraisingCurrency?: string | null;
    fundraisingUse?: string | null;
    equityPercentage?: string | null;
    valuationTerms?: string | null;
}

export interface ClaimRepository {
    /**
     * Creates a batch of claims awaiting confirmation for a visible pitch.
     *
     * @param pitchId Pitch identifier.
     * @param claims Claims recognized from the pitch input.
     * @returns The number of persisted claims.
     */
    createMany(
        pitchId: string,
        claims: ReadonlyArray<{
            claimText: string;
            claimKind: Claim['claimKind'];
        }>,
    ): Promise<number>;

    /**
     * Lists claims belonging to a visible pitch.
     *
     * @param pitchId Pitch identifier.
     * @returns Claims ordered from oldest to newest.
     */
    listByPitchId(pitchId: string): Promise<ReadonlyArray<Claim>>;

    /**
     * Creates a corrected successor and closes its pending predecessor atomically.
     *
     * @param pitchId Pitch identifier.
     * @param predecessorId Pending claim being corrected.
     * @param claimText Corrected claim text.
     * @returns The new pending successor claim.
     * @throws {ClaimNotFoundError} When the predecessor is not visible.
     * @throws {ClaimStateConflictError} When the predecessor is no longer current.
     */
    createSuccessor(pitchId: string, predecessorId: string, claimText: string): Promise<Claim>;

    /**
     * Rejects a current pending claim without creating a successor.
     *
     * @param pitchId Pitch identifier.
     * @param claimId Pending claim being rejected.
     * @returns The rejected claim.
     * @throws {ClaimStateConflictError} When the claim is no longer current.
     */
    reject(pitchId: string, claimId: string): Promise<Claim>;

    /**
     * Confirms current claims and returns the resulting claim history.
     *
     * @param pitchId Pitch identifier.
     * @returns The claim history after current claims are confirmed.
     * @throws {NoAcceptedClaimsError} When the pitch has no current accepted claims.
     */
    confirmCurrent(pitchId: string): Promise<ReadonlyArray<Claim>>;
}

export interface PitchRepositorySet {
    assets: AssetRepository;
    claims: ClaimRepository;
    pitches: PitchRepository;
}

export interface PitchUnitOfWork {
    /**
     * Runs pitch work inside an authenticated transaction-scoped database context.
     *
     * @param userId Authenticated user identifier.
     * @param operation Repository operations to execute atomically.
     * @returns The value returned by the operation after commit.
     */
    run<Result>(
        userId: string,
        operation: (repositories: PitchRepositorySet) => Promise<Result>,
    ): Promise<Result>;
}
