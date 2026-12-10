import { z } from 'zod';

import { createInvestorTool, type InvestorTool } from '@/server/investors/execution';

const maximumMarketSizeInput = 1_000_000;

const calculateMarketSizeSchema = z.strictObject({
    annualRevenuePerCustomer: z.number().check(z.positive(), z.lte(maximumMarketSizeInput)),
    currencyCode: z.string().regex(/^[A-Z]{3}$/),
    obtainableCustomerPercentage: z.number().check(z.gte(0), z.lte(100)),
    serviceableCustomerPercentage: z.number().check(z.gte(0), z.lte(100)),
    totalPotentialCustomers: z.int().check(z.positive(), z.lte(maximumMarketSizeInput)),
});

export interface MarketSizeCalculationInput {
    annualRevenuePerCustomer: number;
    currencyCode: string;
    obtainableCustomerPercentage: number;
    serviceableCustomerPercentage: number;
    totalPotentialCustomers: number;
}

export interface MarketSizeCalculation {
    assumptions: MarketSizeCalculationInput;
    method: 'tam_sam_som';
    marketSize: {
        sam: number;
        som: number;
        tam: number;
    };
}

/**
 * Creates the deterministic market-size calculation tool owned by this investor.
 *
 * @returns The market-size investor tool.
 */
export function createCalculateMarketSizeTool(): InvestorTool {
    return createInvestorTool({
        description:
            'Calculate TAM, SAM, and SOM from explicit customer-count, revenue, and percentage assumptions. This deterministic tool does not research, validate, or infer assumptions.',
        execute: (input) => JSON.stringify(calculateMarketSize(input)),
        input: {
            jsonSchema: {
                type: 'object',
                properties: {
                    annualRevenuePerCustomer: {
                        type: 'number',
                        exclusiveMinimum: 0,
                        maximum: maximumMarketSizeInput,
                    },
                    currencyCode: { pattern: '^[A-Z]{3}$', type: 'string' },
                    obtainableCustomerPercentage: {
                        maximum: 100,
                        minimum: 0,
                        type: 'number',
                    },
                    serviceableCustomerPercentage: {
                        maximum: 100,
                        minimum: 0,
                        type: 'number',
                    },
                    totalPotentialCustomers: {
                        exclusiveMinimum: 0,
                        maximum: maximumMarketSizeInput,
                        type: 'integer',
                    },
                },
                required: [
                    'annualRevenuePerCustomer',
                    'currencyCode',
                    'obtainableCustomerPercentage',
                    'serviceableCustomerPercentage',
                    'totalPotentialCustomers',
                ],
                additionalProperties: false,
            },
            name: 'calculate_market_size_input',
        },
        name: 'calculate_market_size',
        schema: calculateMarketSizeSchema,
    });
}

/**
 * Calculates TAM, SAM, and SOM without researching or interpreting assumptions.
 *
 * @param input Explicit customer, revenue, and market-percentage assumptions.
 * @returns The calculated market sizes and the assumptions used.
 */
export function calculateMarketSize(input: MarketSizeCalculationInput): MarketSizeCalculation {
    const tam = input.totalPotentialCustomers * input.annualRevenuePerCustomer;
    const sam = tam * (input.serviceableCustomerPercentage / 100);
    const som = sam * (input.obtainableCustomerPercentage / 100);

    return {
        assumptions: { ...input },
        marketSize: {
            sam: roundCurrency(sam),
            som: roundCurrency(som),
            tam: roundCurrency(tam),
        },
        method: 'tam_sam_som',
    };
}

function roundCurrency(value: number): number {
    return Math.round((value + Number.EPSILON) * 100) / 100;
}
