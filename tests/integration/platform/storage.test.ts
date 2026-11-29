import { CreateBucketCommand, S3Client } from '@aws-sdk/client-s3';
import { GenericContainer, Wait, type StartedTestContainer } from 'testcontainers';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { ObjectNotFoundError, S3ObjectStorage } from '@/server/platform/storage';

const objectStorageImage = 'pgsty/silo:RELEASE.2026-11-09T00-00-00Z';
const accessKey = 'turing-test';
const secretKey = 'turing-test-secret';
const bucket = 'turing-test-assets';

describe('S3-compatible object storage integration', () => {
    let container: StartedTestContainer | undefined;
    let client: S3Client | undefined;
    let storage: S3ObjectStorage | undefined;

    beforeAll(async () => {
        container = await new GenericContainer(objectStorageImage)
            .withCommand(['server', '/data'])
            .withEnvironment({
                MINIO_ROOT_PASSWORD: secretKey,
                MINIO_ROOT_USER: accessKey,
            })
            .withExposedPorts(9000)
            .withWaitStrategy(Wait.forHttp('/minio/health/live', 9000))
            .start();

        const endpoint = `http://${container.getHost()}:${container.getMappedPort(9000)}`;
        client = new S3Client({
            credentials: { accessKeyId: accessKey, secretAccessKey: secretKey },
            endpoint,
            forcePathStyle: true,
            region: 'us-east-1',
        });
        await client.send(new CreateBucketCommand({ Bucket: bucket }));
        storage = new S3ObjectStorage(client, bucket);
        await storage.ping();
    }, 120_000);

    afterAll(async () => {
        client?.destroy();
        await container?.stop();
    }, 120_000);

    it('stores, reads, inspects, and deletes private objects', async () => {
        const context = getContext();
        const content = new TextEncoder().encode('private deck bytes');
        const metadata = await context.storage.putObject(
            'pitch-assets/integration-deck',
            content,
            'application/pdf',
            { sha256: 'integration-checksum' },
        );

        expect(metadata).toMatchObject({
            byteSize: BigInt(content.byteLength),
            checksum: 'integration-checksum',
            mediaType: 'application/pdf',
        });
        await expect(context.storage.getObject(metadata.key)).resolves.toMatchObject({
            content,
        });
        await expect(context.storage.statObject(metadata.key)).resolves.toMatchObject({
            byteSize: BigInt(content.byteLength),
        });

        await context.storage.deleteObject(metadata.key);
        await expect(context.storage.getObject(metadata.key)).rejects.toBeInstanceOf(
            ObjectNotFoundError,
        );
    });

    function getContext(): { storage: S3ObjectStorage } {
        if (storage === undefined) {
            throw new Error('The object storage integration fixture was not initialized.');
        }

        return { storage };
    }
});
