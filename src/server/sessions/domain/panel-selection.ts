import type { InvestorDefinition } from '@/server/investors/domain/entities';

import { SessionPanelSelectionInvalidError } from './errors';

export const sessionPanelSize = 3;

/** Selects and validates the current session panel policy without coupling it to database shape. */
export function selectInvestorPanel(
    definitions: ReadonlyArray<InvestorDefinition>,
    expectedIds: ReadonlyArray<string>,
): ReadonlyArray<InvestorDefinition> {
    if (expectedIds.length !== sessionPanelSize) {
        throw new SessionPanelSelectionInvalidError();
    }

    const distinctIds = new Set(expectedIds);
    if (distinctIds.size !== expectedIds.length || definitions.length !== expectedIds.length) {
        throw new SessionPanelSelectionInvalidError();
    }

    const resolvedDefinitions: InvestorDefinition[] = [];
    for (const id of expectedIds) {
        const definition = definitions.find((candidate) => candidate.id === id);
        if (definition === undefined) {
            throw new SessionPanelSelectionInvalidError();
        }

        resolvedDefinitions.push(definition);
    }

    const distinctKeys = new Set(resolvedDefinitions.map((definition) => definition.investorKey));

    if (
        resolvedDefinitions.some((definition) => definition.lifecycleStatus !== 'active') ||
        distinctKeys.size !== resolvedDefinitions.length
    ) {
        throw new SessionPanelSelectionInvalidError();
    }

    return resolvedDefinitions;
}
