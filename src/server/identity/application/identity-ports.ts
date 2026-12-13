import type {
    AuthSessionRepository,
    CredentialRepository,
    UserRepository,
} from '@/server/identity/domain/repositories';

export interface IdentityRepositorySet {
    credentials: CredentialRepository;
    sessions: AuthSessionRepository;
    users: UserRepository;
}

export interface IdentityUnitOfWork {
    /**
     * Runs repository work inside one short transaction.
     *
     * @param operation Repository operations to execute atomically.
     * @returns The value returned by the operation after commit.
     */
    run<Result>(
        operation: (repositories: IdentityRepositorySet) => Promise<Result>,
    ): Promise<Result>;
}
