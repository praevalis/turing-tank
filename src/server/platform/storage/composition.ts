import { S3Client } from '@aws-sdk/client-s3';

import { getServerConfig } from '@/server/platform/config';

import type { ObjectStorage } from './object-storage';
import { S3ObjectStorage } from './s3-object-storage';

export interface ObjectStorageApplication {
    storage: ObjectStorage;
    close(): Promise<void>;
}

/**
 * Composes the configured S3-compatible object storage client.
 *
 * @returns The object-storage boundary and a disposer for its client.
 */
export function createObjectStorageApplication(): ObjectStorageApplication {
    const config = getServerConfig();
    const client = new S3Client({
        credentials: {
            accessKeyId: config.OBJECT_STORAGE_ACCESS_KEY,
            secretAccessKey: config.OBJECT_STORAGE_SECRET_KEY,
        },
        endpoint: config.OBJECT_STORAGE_ENDPOINT_URL,
        forcePathStyle: true,
        region: config.OBJECT_STORAGE_REGION,
    });

    return {
        close: async () => {
            client.destroy();
        },
        storage: new S3ObjectStorage(client, config.OBJECT_STORAGE_BUCKET),
    };
}
