export type InvestorKey =
    'market-and-growth' | 'product-technology-and-defensibility' | 'capital-and-execution';

export type InvestorDefinition =
    | {
          key: 'market-and-growth';
          label: 'Market & Growth';
          chairIndex: 0;
      }
    | {
          key: 'product-technology-and-defensibility';
          label: 'Product, Technology & Defensibility';
          chairIndex: 1;
      }
    | {
          key: 'capital-and-execution';
          label: 'Capital & Execution';
          chairIndex: 2;
      };

export const investorDefinitions: Readonly<Record<InvestorKey, InvestorDefinition>> = {
    'capital-and-execution': {
        chairIndex: 2,
        key: 'capital-and-execution',
        label: 'Capital & Execution',
    },
    'market-and-growth': {
        chairIndex: 0,
        key: 'market-and-growth',
        label: 'Market & Growth',
    },
    'product-technology-and-defensibility': {
        chairIndex: 1,
        key: 'product-technology-and-defensibility',
        label: 'Product, Technology & Defensibility',
    },
};

/**
 * Resolves an investor key to its display metadata and scene chair.
 *
 * @param key Machine-readable investor key.
 * @returns Investor metadata.
 */
export function getInvestorDefinition(key: InvestorKey): InvestorDefinition {
    return investorDefinitions[key];
}
