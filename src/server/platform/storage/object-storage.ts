export interface ObjectMetadata {
    key: string;
    byteSize: bigint;
    mediaType: string | null;
    checksum: string | null;
    etag: string | null;
    metadata: Readonly<Record<string, string>>;
}

export interface StoredObject {
    content: Uint8Array;
    metadata: ObjectMetadata;
}

export interface ObjectStorage {
    /**
     * Stores bytes at an application-owned opaque key.
     *
     * @param key Opaque object key selected by the application service.
     * @param content Complete object content.
     * @param mediaType Media type recorded with the object.
     * @param metadata Optional application metadata.
     * @returns Metadata describing the stored object.
     */
    putObject(
        key: string,
        content: Uint8Array,
        mediaType: string,
        metadata?: Readonly<Record<string, string>>,
    ): Promise<ObjectMetadata>;

    /**
     * Retrieves object bytes and metadata.
     *
     * @param key Opaque object key.
     * @returns The stored bytes and metadata.
     */
    getObject(key: string): Promise<StoredObject>;

    /**
     * Retrieves metadata without downloading object content.
     *
     * @param key Opaque object key.
     * @returns Metadata describing the stored object.
     */
    statObject(key: string): Promise<ObjectMetadata>;

    /**
     * Deletes an object from private storage.
     *
     * @param key Opaque object key.
     */
    deleteObject(key: string): Promise<void>;

    /**
     * Verifies that the configured bucket is available.
     */
    ping(): Promise<void>;
}
