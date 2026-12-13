import type { InvestorDefinition } from './entities';

export interface InvestorDefinitionRepository {
    /** Lists the currently selectable investor revisions. */
    listActive(): Promise<ReadonlyArray<InvestorDefinition>>;

    /** Finds active investor revisions by their immutable registry identifiers. */
    findActiveByIds(ids: ReadonlyArray<string>): Promise<ReadonlyArray<InvestorDefinition>>;

    /** Finds pinned investor revisions, including retired definitions. */
    findByIds(ids: ReadonlyArray<string>): Promise<ReadonlyArray<InvestorDefinition>>;
}
