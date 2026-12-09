import type { InvestorDefinition } from '../domain/entities';
import type { InvestorUnitOfWork } from '../domain/repositories';

export interface InvestorPublicProfile {
    id: string;
    investorKey: string;
    revision: number;
    displayName: string;
    publicFocus: string;
    profileDescription: string;
}

/** Coordinates authenticated reads of investor profiles safe for founder-facing views. */
export class InvestorService {
    public constructor(private readonly unitOfWork: InvestorUnitOfWork) {}

    /** Lists currently active investor profiles without private behavior details. */
    public listPublicProfiles(userId: string): Promise<ReadonlyArray<InvestorPublicProfile>> {
        return this.unitOfWork.run(userId, async ({ investors }) => {
            const definitions = await investors.listActive();
            return definitions.map(toInvestorPublicProfile);
        });
    }
}

/** Projects an investor definition into the founder-facing profile returned by this service. */
function toInvestorPublicProfile(definition: InvestorDefinition): InvestorPublicProfile {
    return {
        displayName: definition.displayName,
        id: definition.id,
        investorKey: definition.investorKey,
        profileDescription: definition.profileDescription,
        publicFocus: definition.publicFocus,
        revision: definition.revision,
    };
}
