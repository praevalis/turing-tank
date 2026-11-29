import type { Asset, Claim, Pitch } from './entities';
import type { AssetUploadStatus } from './enums';

export interface PitchRepository {
    /**
     * Creates a draft pitch and, when supplied, its deck asset in one transaction.
     *
     * @param userId User identifier owning the pitch.
     * @param textInput Optional founder-provided pitch text.
     * @param fundraisingAmount Required fundraising amount.
     * @param fundraisingCurrency Currency for the fundraising amount.
     * @param fundraisingUse Intended use of the fundraising amount.
     * @param deckAsset Optional prepared deck metadata.
     * @returns The persisted pitch.
     */
    create(
        userId: string,
        textInput: string | null,
        fundraisingAmount: string,
        fundraisingCurrency: string,
        fundraisingUse: string,
        deckAsset?: Omit<Asset, 'createdAt' | 'id' | 'updatedAt'>,
        equityPercentage?: string | null,
        valuationTerms?: string | null,
    ): Promise<Pitch>;

    /**
     * Updates a draft pitch before founder verification.
     *
     * @param pitchId Pitch identifier.
     * @param textInput Optional founder-provided pitch text.
     * @param fundraisingAmount Required fundraising amount.
     * @param fundraisingCurrency Currency for the fundraising amount.
     * @param fundraisingUse Intended use of the fundraising amount.
     * @returns The updated pitch, or undefined when it is not visible.
     */
    updateDraft(
        pitchId: string,
        textInput: string | null,
        fundraisingAmount: string,
        fundraisingCurrency: string,
        fundraisingUse: string,
        equityPercentage?: string | null,
        valuationTerms?: string | null,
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

export interface ClaimRepository {
    /**
     * Creates an unverified claim for a visible pitch.
     *
     * @param pitchId Pitch identifier.
     * @param claimText Claim text.
     * @param claimKind Claim classification.
     * @returns The persisted claim.
     */
    create(pitchId: string, claimText: string, claimKind: Claim['claimKind']): Promise<Claim>;

    /**
     * Lists claims belonging to a visible pitch.
     *
     * @param pitchId Pitch identifier.
     * @returns Claims ordered from oldest to newest.
     */
    listByPitchId(pitchId: string): Promise<ReadonlyArray<Claim>>;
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
