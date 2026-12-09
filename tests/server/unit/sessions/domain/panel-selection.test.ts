import { describe, expect, it } from 'vitest';

import type { InvestorDefinition } from '@/server/investors/domain/entities';
import { SessionPanelSelectionInvalidError } from '@/server/sessions/domain/errors';
import { selectInvestorPanel } from '@/server/sessions/domain/panel-selection';

describe('session panel selection', () => {
    it('preserves the requested order for three distinct active definitions', () => {
        const definitions = createDefinitions();

        const selected = selectInvestorPanel(definitions, [
            'investor-capital',
            'investor-market',
            'investor-product',
        ]);

        expect(selected.map((definition) => definition.id)).toEqual([
            'investor-capital',
            'investor-market',
            'investor-product',
        ]);
    });

    it.each([
        ['an incorrect panel size', ['investor-market', 'investor-product']],
        ['duplicate definitions', ['investor-market', 'investor-market', 'investor-product']],
        ['an unknown definition', ['investor-market', 'investor-product', 'missing']],
    ])('rejects %s', (_description, ids) => {
        expect(() => selectInvestorPanel(createDefinitions(), ids)).toThrow(
            SessionPanelSelectionInvalidError,
        );
    });

    it('rejects retired definitions', () => {
        const definitions = createDefinitions().map((definition) =>
            definition.investorKey === 'market-and-growth'
                ? { ...definition, lifecycleStatus: 'retired' as const }
                : definition,
        );

        expect(() =>
            selectInvestorPanel(definitions, [
                'investor-market',
                'investor-product',
                'investor-capital',
            ]),
        ).toThrow(SessionPanelSelectionInvalidError);
    });

    it('rejects two revisions of the same investor key', () => {
        const [marketDefinition] = createDefinitions();
        if (marketDefinition === undefined) {
            throw new Error('The market investor fixture is missing.');
        }

        const definitions = [
            ...createDefinitions(),
            {
                ...marketDefinition,
                id: 'investor-market-revision-2',
                revision: 2,
            },
        ];

        expect(() =>
            selectInvestorPanel(definitions, [
                'investor-market',
                'investor-market-revision-2',
                'investor-product',
            ]),
        ).toThrow(SessionPanelSelectionInvalidError);
    });
});

function createDefinitions(): ReadonlyArray<InvestorDefinition> {
    const now = new Date('2026-01-01T00:00:00.000Z');
    return [
        createDefinition('investor-market', 'market-and-growth'),
        createDefinition('investor-product', 'product-technology-and-defensibility'),
        createDefinition('investor-capital', 'capital-and-execution'),
    ].map((definition) => ({ ...definition, createdAt: now, updatedAt: now }));
}

function createDefinition(id: string, investorKey: string): InvestorDefinition {
    return {
        createdAt: new Date(0),
        displayName: investorKey,
        id,
        investorKey,
        lifecycleStatus: 'active',
        profileDescription: investorKey,
        publicFocus: investorKey,
        revision: 1,
        updatedAt: new Date(0),
    };
}
