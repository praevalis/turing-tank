import {
    DeleteObjectCommand,
    GetObjectCommand,
    HeadBucketCommand,
    HeadObjectCommand,
    PutObjectCommand,
    S3Client,
} from '@aws-sdk/client-s3';

import {
    ObjectNotFoundError,
    ObjectStorageResponseError,
    ObjectStorageUnavailableError,
} from './errors';
import type { ObjectMetadata, ObjectStorage, StoredObject } from './object-storage';

/** Implements the application storage contract through an S3-compatible API. */
export class S3ObjectStorage implements ObjectStorage {
    public constructor(
        private readonly client: S3Client,
        private readonly bucket: string,
    ) {}

    /**
     * Stores bytes at an application-owned key.
     *
     * @param key Opaque object key selected by the application service.
     * @param content Complete object content.
     * @param mediaType Media type recorded with the object.
     * @param metadata Optional application metadata.
     * @returns Metadata describing the stored object.
     */
    public async putObject(
        key: string,
        content: Uint8Array,
        mediaType: string,
        metadata: Readonly<Record<string, string>> = {},
    ): Promise<ObjectMetadata> {
        try {
            const response = await this.client.send(
                new PutObjectCommand({
                    Bucket: this.bucket,
                    Body: content,
                    ContentLength: content.byteLength,
                    ContentType: mediaType,
                    Key: key,
                    Metadata: metadata,
                }),
            );

            return mapMetadata(key, content.byteLength, mediaType, response.ETag, metadata);
        } catch (error: unknown) {
            throw mapStorageError(error);
        }
    }

    /**
     * Retrieves object bytes and metadata.
     *
     * @param key Opaque object key.
     * @returns The stored bytes and metadata.
     */
    public async getObject(key: string): Promise<StoredObject> {
        try {
            const response = await this.client.send(
                new GetObjectCommand({ Bucket: this.bucket, Key: key }),
            );
            if (response.Body === undefined) {
                throw new ObjectStorageResponseError();
            }

            const content = await response.Body.transformToByteArray();
            const metadata = mapMetadata(
                key,
                response.ContentLength ?? content.byteLength,
                response.ContentType ?? null,
                response.ETag,
                response.Metadata ?? {},
            );

            return { content, metadata };
        } catch (error: unknown) {
            throw mapStorageError(error);
        }
    }

    /**
     * Retrieves metadata without downloading object content.
     *
     * @param key Opaque object key.
     * @returns Metadata describing the stored object.
     */
    public async statObject(key: string): Promise<ObjectMetadata> {
        try {
            const response = await this.client.send(
                new HeadObjectCommand({ Bucket: this.bucket, Key: key }),
            );

            return mapMetadata(
                key,
                response.ContentLength ?? 0,
                response.ContentType ?? null,
                response.ETag,
                response.Metadata ?? {},
            );
        } catch (error: unknown) {
            throw mapStorageError(error);
        }
    }

    /**
     * Deletes an object from private storage.
     *
     * @param key Opaque object key.
     */
    public async deleteObject(key: string): Promise<void> {
        try {
            await this.client.send(new DeleteObjectCommand({ Bucket: this.bucket, Key: key }));
        } catch (error: unknown) {
            throw mapStorageError(error);
        }
    }

    /**
     * Verifies that the configured bucket is available.
     */
    public async ping(): Promise<void> {
        try {
            await this.client.send(new HeadBucketCommand({ Bucket: this.bucket }));
        } catch (error: unknown) {
            throw mapStorageError(error);
        }
    }
}

function mapMetadata(
    key: string,
    byteSize: number,
    mediaType: string | null,
    etag: string | undefined,
    metadata: Readonly<Record<string, string>>,
): ObjectMetadata {
    const normalizedMetadata = Object.fromEntries(
        Object.entries(metadata).map(([name, value]) => [name.toLowerCase(), value]),
    );

    return {
        byteSize: BigInt(byteSize),
        checksum: normalizedMetadata.sha256 ?? null,
        etag: etag?.replace(/^"|"$/g, '') ?? null,
        key,
        mediaType,
        metadata: normalizedMetadata,
    };
}

function mapStorageError(error: unknown): Error {
    if (isNotFoundError(error)) {
        return new ObjectNotFoundError();
    }

    if (error instanceof ObjectStorageUnavailableError) {
        return error;
    }

    if (error instanceof ObjectStorageResponseError) {
        return error;
    }

    return new ObjectStorageUnavailableError();
}

function isNotFoundError(error: unknown): boolean {
    if (typeof error !== 'object' || error === null) {
        return false;
    }

    const name = 'name' in error && typeof error.name === 'string' ? error.name : undefined;
    const metadata =
        '$metadata' in error && isRecord(error.$metadata) ? error.$metadata : undefined;
    const statusCode =
        metadata !== undefined && typeof metadata.httpStatusCode === 'number'
            ? metadata.httpStatusCode
            : undefined;

    return statusCode === 404 || name === 'NoSuchKey' || name === 'NotFound';
}

function isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === 'object' && value !== null;
}
