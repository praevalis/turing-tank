export const investorLifecycleStatuses = ['active', 'retired'] as const;
export type InvestorLifecycleStatus = (typeof investorLifecycleStatuses)[number];

export const investorPositions = ['pass', 'interested', 'offer'] as const;
export type InvestorPosition = (typeof investorPositions)[number];
