import { beforeEach, describe, expect, it, vi } from 'vitest';

import {
    DeckTextExtractionError,
    UnsupportedDeckMediaTypeError,
} from '@/server/pitches/domain/errors';
import { PdfDeckTextExtractor } from '@/server/pitches/extraction/pdf-deck-text-extractor';

const pdfParse = vi.hoisted(() => ({
    PDFParse: vi.fn(),
    parser: {
        destroy: vi.fn(),
        getText: vi.fn(),
    },
}));

vi.mock('pdf-parse', () => ({ PDFParse: pdfParse.PDFParse }));

describe('PDF deck text extractor', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        pdfParse.PDFParse.mockImplementation(function (this: Record<string, unknown>) {
            Object.assign(this, pdfParse.parser);
        });
    });

    it('returns trimmed text and destroys the parser', async () => {
        pdfParse.parser.getText.mockResolvedValue({ text: '  Deck text  ' });

        await expect(
            new PdfDeckTextExtractor().extract(new Uint8Array([1]), 'application/pdf'),
        ).resolves.toBe('Deck text');
        expect(pdfParse.parser.destroy).toHaveBeenCalledOnce();
    });

    it('allows decks without a readable text layer', async () => {
        pdfParse.parser.getText.mockResolvedValue({ text: '   ' });

        await expect(
            new PdfDeckTextExtractor().extract(new Uint8Array([1]), 'application/pdf'),
        ).resolves.toBe('');
    });

    it('maps parser failures to a stable domain error and destroys the parser', async () => {
        const parserError = new Error('Invalid PDF');
        pdfParse.parser.getText.mockRejectedValue(parserError);

        const error = await new PdfDeckTextExtractor()
            .extract(new Uint8Array([1]), 'application/pdf')
            .catch((caughtError: unknown) => caughtError);

        expect(error).toMatchObject({
            cause: parserError,
            code: 'deck_text_extraction_failed',
        });
        expect(error).toBeInstanceOf(DeckTextExtractionError);
        expect(pdfParse.parser.destroy).toHaveBeenCalled();
    });

    it('rejects unsupported media types before creating a parser', async () => {
        await expect(
            new PdfDeckTextExtractor().extract(new Uint8Array([1]), 'text/plain'),
        ).rejects.toBeInstanceOf(UnsupportedDeckMediaTypeError);
        expect(pdfParse.PDFParse).not.toHaveBeenCalled();
    });
});
