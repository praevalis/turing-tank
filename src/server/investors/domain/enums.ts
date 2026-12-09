export const investorLifecycleStatuses = ['active', 'retired'] as const;
export type InvestorLifecycleStatus = (typeof investorLifecycleStatuses)[number];
