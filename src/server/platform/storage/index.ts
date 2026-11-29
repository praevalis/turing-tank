export { createObjectStorageApplication } from './composition';
export {
    ObjectNotFoundError,
    ObjectStorageResponseError,
    ObjectStorageUnavailableError,
} from './errors';
export { S3ObjectStorage } from './s3-object-storage';
export type { ObjectMetadata, ObjectStorage, StoredObject } from './object-storage';
