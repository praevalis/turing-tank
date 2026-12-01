import { PDFParse } from 'pdf-parse';

import type { DeckTextExtractor } from '@/server/pitches/domain/deck-text-extractor';
import {
    DeckTextExtractionError,
    UnsupportedDeckMediaTypeError,
} from '@/server/pitches/domain/errors';

/** Extracts text from PDF pitch decks without making the deck canonical. */
export class PdfDeckTextExtractor implements DeckTextExtractor {
    public readonly key = 'pdf-parse';

    /**
     * Extracts text from a PDF deck.
     *
     * @param content PDF bytes retrieved from private object storage.
     * @param mediaType Stored deck media type.
     * @returns Extracted text.
     * @throws {UnsupportedDeckMediaTypeError} When the media type is not a PDF.
     * @throws {DeckTextExtractionError} When the PDF parser cannot read the deck.
     */
    public async extract(content: Uint8Array, mediaType: string): Promise<string> {
        if (mediaType !== 'application/pdf') {
            throw new UnsupportedDeckMediaTypeError();
        }

        const parser = new PDFParse({ data: content });
        try {
            const result = await parser.getText();
            return result.text.trim();
        } catch (error: unknown) {
            throw new DeckTextExtractionError(error);
        } finally {
            await parser.destroy();
        }
    }
}
