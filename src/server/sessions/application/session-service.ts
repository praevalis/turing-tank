import type { InvestorPublicProfile } from '@/server/investors/application/investor-service';
import type { InvestorDefinition } from '@/server/investors/domain/entities';
import type { Session, SessionInvestorDefinition } from '@/server/sessions/domain/entities';
import { selectInvestorPanel } from '@/server/sessions/domain/panel-selection';
import type { SessionUnitOfWork } from '@/server/sessions/domain/repositories';

/** Coordinates authenticated session bootstrap and pitch attachment. */
export class SessionService {
    public constructor(
        private readonly unitOfWork: SessionUnitOfWork,
        private readonly activeBudgetMs = BigInt(600_000),
    ) {}

    /**
     * Starts an intake session before a pitch has been selected.
     *
     * @param userId Authenticated user identifier.
     * @returns The new intake session and its pinned investor panel.
     */
    public start(
        userId: string,
        investorDefinitionIds?: ReadonlyArray<string>,
    ): Promise<{
        session: Session;
        investorPanel: ReadonlyArray<InvestorPublicProfile>;
    }> {
        return this.unitOfWork.run(
            userId,
            async ({ investorDefinitions, sessionInvestorDefinitions, sessions }) => {
                const definitions =
                    investorDefinitionIds === undefined
                        ? await investorDefinitions.listActive()
                        : await investorDefinitions.findActiveByIds(investorDefinitionIds);
                const expectedIds = investorDefinitionIds ?? definitions.map(({ id }) => id);
                const selectedDefinitions = selectInvestorPanel(definitions, expectedIds);
                const session = await sessions.create(userId, this.activeBudgetMs);

                await sessionInvestorDefinitions.createMany(
                    session.id,
                    selectedDefinitions.map((definition) => definition.id),
                );

                return {
                    investorPanel: selectedDefinitions.map(toSessionInvestorProfile),
                    session,
                };
            },
        );
    }

    /**
     * Retrieves a session visible to the authenticated user.
     *
     * @param userId Authenticated user identifier.
     * @param sessionId Session identifier.
     * @returns The session and its pinned investor panel, or undefined when it is not visible.
     */
    public get(
        userId: string,
        sessionId: string,
    ): Promise<
        | {
              session: Session;
              investorPanel: ReadonlyArray<InvestorPublicProfile>;
          }
        | undefined
    > {
        return this.unitOfWork.run(
            userId,
            async ({ investorDefinitions, sessionInvestorDefinitions, sessions }) => {
                const session = await sessions.findById(sessionId);
                if (session === undefined) {
                    return undefined;
                }

                const memberships = await sessionInvestorDefinitions.listBySessionId(session.id);
                const definitions = await investorDefinitions.findByIds(
                    memberships.map(({ investorDefinitionId }) => investorDefinitionId),
                );

                return {
                    investorPanel: toSessionInvestorProfiles(memberships, definitions),
                    session,
                };
            },
        );
    }

    /**
     * Attaches a draft pitch while keeping an intake session resumable.
     *
     * @param userId Authenticated user identifier.
     * @param sessionId Session identifier.
     * @param pitchId Draft pitch identifier.
     * @returns The intake session, or undefined when the session or pitch is not visible.
     */
    public attachDraftPitch(
        userId: string,
        sessionId: string,
        pitchId: string,
    ): Promise<Session | undefined> {
        return this.unitOfWork.run(userId, ({ sessions }) =>
            sessions.attachDraftPitch(sessionId, pitchId),
        );
    }

    /**
     * Begins founder review after intake processing has generated claims.
     *
     * @param userId Authenticated user identifier.
     * @param sessionId Session identifier.
     * @returns The review session, or undefined when it is not visible.
     */
    public beginReview(userId: string, sessionId: string): Promise<Session | undefined> {
        return this.unitOfWork.run(userId, ({ sessions }) => sessions.beginReview(sessionId));
    }

    /**
     * Activates a review session after its pitch has been verified.
     *
     * @param userId Authenticated user identifier.
     * @param sessionId Session identifier.
     * @param pitchId Verified pitch identifier.
     * @returns The active session, or undefined when it is not visible.
     */
    public activate(
        userId: string,
        sessionId: string,
        pitchId: string,
    ): Promise<Session | undefined> {
        return this.unitOfWork.run(userId, ({ sessions }) => sessions.activate(sessionId, pitchId));
    }
}

/** Projects pinned investor definitions into the session's founder-facing read model. */
function toSessionInvestorProfile(definition: InvestorDefinition): InvestorPublicProfile {
    return {
        id: definition.id,
        investorKey: definition.investorKey,
        revision: definition.revision,
        displayName: definition.displayName,
        publicFocus: definition.publicFocus,
        profileDescription: definition.profileDescription,
    };
}

function toSessionInvestorProfiles(
    memberships: ReadonlyArray<SessionInvestorDefinition>,
    definitions: ReadonlyArray<InvestorDefinition>,
): ReadonlyArray<InvestorPublicProfile> {
    const definitionsById = new Map(
        definitions.map((definition) => [definition.id, definition] as const),
    );

    return memberships.flatMap((membership) => {
        const definition = definitionsById.get(membership.investorDefinitionId);
        return definition === undefined ? [] : [toSessionInvestorProfile(definition)];
    });
}
