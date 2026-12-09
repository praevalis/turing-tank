import type { Generated } from 'kysely';

import type { InvestorLifecycleStatus } from '../domain/enums';

export interface InvestorDefinitionsTable {
    id: string;
    investor_key: string;
    revision: number;
    display_name: string;
    public_focus: string;
    profile_description: string;
    lifecycle_status: InvestorLifecycleStatus;
    created_at: Generated<Date>;
    updated_at: Generated<Date>;
}
