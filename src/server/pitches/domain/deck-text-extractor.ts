export interface DeckTextExtractor {
    readonly key: string;

    /**
     * Extracts reviewable text from a deck.
     *
     * @param content Deck bytes retrieved from private object storage.
     * @param mediaType Stored deck media type.
     * @returns Extracted text.
     */
    extract(content: Uint8Array, mediaType: string): Promise<string>;
}
