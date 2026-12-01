export interface DeckTextExtractor {
    readonly key: string;

    /**
     * Extracts reviewable text from a deck.
     *
     * @param content Deck bytes retrieved from private object storage.
     * @param mediaType Stored deck media type.
     * @returns Extracted text, which may be empty when the deck has no readable text layer.
     */
    extract(content: Uint8Array, mediaType: string): Promise<string>;
}
