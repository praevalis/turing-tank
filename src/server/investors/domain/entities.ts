import type { InvestorLifecycleStatus } from './enums';

export interface InvestorDefinition {
    id: string;
    investorKey: string;
    revision: number;
    displayName: string;
    publicFocus: string;
    profileDescription: string;
    lifecycleStatus: InvestorLifecycleStatus;
    createdAt: Date;
    updatedAt: Date;
}
