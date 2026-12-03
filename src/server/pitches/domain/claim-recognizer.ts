import type { claimKinds } from './enums';

export interface RecognizedClaim {
    claimKind: (typeof claimKinds)[number];
    claimText: string;
}

export interface ClaimRecognizer {
    /**
     * Recognizes claims from transient pitch material.
     *
     * @param source Founder text and transient deck text.
     * @returns Claims ready for transactional persistence.
     */
    recognize(source: string): Promise<ReadonlyArray<RecognizedClaim>>;
}
