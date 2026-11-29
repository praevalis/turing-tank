import { TuringError } from '@/server/platform/errors';

export class ObjectNotFoundError extends TuringError {
    public constructor() {
        super('object_not_found', 'The stored object was not found.', {
            kind: 'missing_resource',
        });
    }
}

export class ObjectStorageResponseError extends TuringError {
    public constructor() {
        super('object_storage_invalid_response', 'Object storage returned an invalid response.', {
            kind: 'internal_failure',
        });
    }
}

export class ObjectStorageUnavailableError extends TuringError {
    public constructor() {
        super('object_storage_unavailable', 'Object storage is unavailable.', {
            kind: 'internal_failure',
        });
    }
}
