import type { Selectable } from 'kysely';

import type { InvestorDefinition } from '../domain/entities';
import type { InvestorDefinitionRepository } from '../domain/repositories';

import type { InvestorsDatabaseExecutor } from './database';
import type { InvestorDefinitionsTable } from './tables';

type InvestorDefinitionRow = Selectable<InvestorDefinitionsTable>;

/** Reads immutable investor registry revisions and their public metadata. */
export class KyselyInvestorDefinitionRepository implements InvestorDefinitionRepository {
    public constructor(private readonly database: InvestorsDatabaseExecutor) {}

    /** Lists active investor revisions in stable registry order. */
    public async listActive(): Promise<ReadonlyArray<InvestorDefinition>> {
        const rows = await this.database
            .withSchema('turing_app')
            .selectFrom('investor_definitions')
            .selectAll()
            .where('lifecycle_status', '=', 'active')
            .orderBy('investor_key', 'asc')
            .execute();

        return rows.map(mapInvestorDefinition);
    }

    /** Finds active investor revisions by their immutable identifiers. */
    public async findActiveByIds(
        ids: ReadonlyArray<string>,
    ): Promise<ReadonlyArray<InvestorDefinition>> {
        if (ids.length === 0) {
            return [];
        }

        const rows = await this.database
            .withSchema('turing_app')
            .selectFrom('investor_definitions')
            .selectAll()
            .where('lifecycle_status', '=', 'active')
            .where('id', 'in', ids)
            .orderBy('investor_key', 'asc')
            .execute();

        return rows.map(mapInvestorDefinition);
    }

    /** Finds investor revisions by immutable identifiers, including retired rows. */
    public async findByIds(ids: ReadonlyArray<string>): Promise<ReadonlyArray<InvestorDefinition>> {
        if (ids.length === 0) {
            return [];
        }

        const rows = await this.database
            .withSchema('turing_app')
            .selectFrom('investor_definitions')
            .selectAll()
            .where('id', 'in', ids)
            .orderBy('investor_key', 'asc')
            .execute();

        return rows.map(mapInvestorDefinition);
    }
}

function mapInvestorDefinition(row: InvestorDefinitionRow): InvestorDefinition {
    return {
        createdAt: row.created_at,
        displayName: row.display_name,
        id: row.id,
        investorKey: row.investor_key,
        lifecycleStatus: row.lifecycle_status,
        profileDescription: row.profile_description,
        publicFocus: row.public_focus,
        revision: row.revision,
        updatedAt: row.updated_at,
    };
}
