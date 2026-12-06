import { ApiClientError } from '@/lib/api-client';

/** Identifies an expired or invalid authenticated session response. */
export function isSessionInvalid(error: unknown): boolean {
    return error instanceof ApiClientError && error.code === 'session_invalid';
}

/** Converts a known client error into safe copy suitable for the session UI. */
export function toUserMessage(error: unknown): string {
    if (!(error instanceof ApiClientError)) {
        return error instanceof Error ? error.message : 'The room could not be loaded.';
    }

    const messages: Readonly<Record<string, string>> = {
        claims_not_recognized:
            'The panel could not identify a meaningful claim. Add more context and try again.',
        claim_not_found: 'That claim is no longer available. Reload the review to continue.',
        claim_state_conflict:
            'That claim changed in another window. Reload the review to continue.',
        claim_text_empty: 'Enter a corrected claim before saving it.',
        deck_text_empty:
            'The PDF did not contain readable text. Add a short pitch or choose another PDF.',
        deck_text_extraction_failed:
            'The PDF could not be read. Add a short pitch or choose another PDF.',
        model_configuration_invalid: 'The panel could not complete this step. Please try again.',
        model_internal_failure: 'The panel could not complete this step. Please try again.',
        model_unavailable: 'The panel is temporarily unavailable. Please try again.',
        no_accepted_claims: 'Keep at least one claim before confirming your pitch.',
        pitch_incomplete: 'Complete the pitch and fundraising ask before continuing.',
        pitch_state_conflict: 'This pitch changed in another window. Reload the room to continue.',
        session_state_conflict:
            'This session changed in another window. Reload the room to continue.',
    };
    return messages[error.code] ?? 'The panel could not complete this step. Please try again.';
}
