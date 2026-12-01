import { z } from 'zod';

import {
    InvalidInputError,
    MalformedRequestError,
    type FieldErrors,
} from '@/server/platform/errors';

/**
 * Parses a JSON request body against a transport schema.
 *
 * @typeParam Schema Zod schema type used to validate the body.
 * @param request Incoming request.
 * @param schema Zod schema for the endpoint body.
 * @returns The validated request body.
 * @throws {MalformedRequestError} When the body is not valid JSON.
 * @throws {InvalidInputError} When the body fails the schema.
 */
export async function parseRequestBody<Schema extends z.ZodType>(
    request: Request,
    schema: Schema,
): Promise<z.output<Schema>> {
    let body: unknown;
    try {
        body = await request.json();
    } catch {
        throw new MalformedRequestError();
    }

    const result = schema.safeParse(body);
    if (!result.success) {
        throw new InvalidInputError(getFieldErrors(result.error));
    }

    return result.data;
}

/** Converts the first issue for each top-level field into transport field errors. */
export function getFieldErrors(error: z.ZodError): FieldErrors {
    const fieldErrors: Record<string, string> = {};

    for (const issue of error.issues) {
        const field = issue.path[0];
        if (typeof field !== 'string' || fieldErrors[field] !== undefined) {
            continue;
        }

        fieldErrors[field] = issue.message;
    }

    return fieldErrors;
}

/** Returns a string form value or null when the form field is not text. */
export function getFormValue(formData: FormData, field: string): string | null {
    const value = formData.get(field);
    return typeof value === 'string' ? value : null;
}
