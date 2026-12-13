import { z } from 'zod';

import { parseDatabaseConfig, type DatabaseConfig } from './database';

const serverConfigSchema = z.object({
    AUTH_SESSION_DURATION_SECONDS: z.coerce.number().int().positive().default(2_592_000),
    NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
    LOG_LEVEL: z.enum(['debug', 'info', 'warn', 'error']).default('info'),
    OBJECT_STORAGE_ACCESS_KEY: z.string().min(1).default('turing-tank-local'),
    OBJECT_STORAGE_BUCKET: z.string().min(1).default('turing-tank-assets'),
    OBJECT_STORAGE_ENDPOINT_URL: z.url().default('http://localhost:9000'),
    OBJECT_STORAGE_REGION: z.string().min(1).default('us-east-1'),
    OBJECT_STORAGE_SECRET_KEY: z.string().min(1).default('change-me-object-store'),
    SESSION_ACTIVE_BUDGET_SECONDS: z.coerce.number().int().positive().default(600),
    SESSION_EXECUTION_LEASE_SECONDS: z.coerce.number().int().positive().default(120),
});

export type ServerConfig = z.infer<typeof serverConfigSchema> & DatabaseConfig;

// Runtime configuration is a process-scoped singleton: validate it once and reuse the immutable value.
let cachedServerConfig: ServerConfig | undefined;

/**
 * Parses private server configuration values.
 *
 * @param env Environment values available to the server.
 * @returns Validated server configuration.
 * @throws {z.ZodError} If a supplied server configuration value is invalid.
 */
export function parseServerConfig(env: Record<string, string | undefined>): ServerConfig {
    return {
        ...serverConfigSchema.parse(env),
        ...parseDatabaseConfig(env),
    };
}

/**
 * Loads and validates private server configuration from the process environment.
 *
 * @returns Validated server configuration.
 * @throws {z.ZodError} If a supplied server configuration value is invalid.
 */
export function getServerConfig(): ServerConfig {
    if (cachedServerConfig === undefined) {
        cachedServerConfig = parseServerConfig({
            AUTH_SESSION_DURATION_SECONDS: process.env.AUTH_SESSION_DURATION_SECONDS,
            DATABASE_HOST: process.env.DATABASE_HOST,
            DATABASE_NAME: process.env.DATABASE_NAME,
            DATABASE_PASSWORD: process.env.DATABASE_PASSWORD,
            DATABASE_PORT: process.env.DATABASE_PORT,
            DATABASE_SSL: process.env.DATABASE_SSL,
            DATABASE_USER: process.env.DATABASE_USER,
            LOG_LEVEL: process.env.LOG_LEVEL,
            NODE_ENV: process.env.NODE_ENV,
            OBJECT_STORAGE_ACCESS_KEY: process.env.OBJECT_STORAGE_ACCESS_KEY,
            OBJECT_STORAGE_BUCKET: process.env.OBJECT_STORAGE_BUCKET,
            OBJECT_STORAGE_ENDPOINT_URL: process.env.OBJECT_STORAGE_ENDPOINT_URL,
            OBJECT_STORAGE_REGION: process.env.OBJECT_STORAGE_REGION,
            OBJECT_STORAGE_SECRET_KEY: process.env.OBJECT_STORAGE_SECRET_KEY,
            SESSION_ACTIVE_BUDGET_SECONDS: process.env.SESSION_ACTIVE_BUDGET_SECONDS,
            SESSION_EXECUTION_LEASE_SECONDS: process.env.SESSION_EXECUTION_LEASE_SECONDS,
        });
    }

    return cachedServerConfig;
}
