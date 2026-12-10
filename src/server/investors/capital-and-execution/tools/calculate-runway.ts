import { z } from 'zod';

import { createInvestorTool, type InvestorTool } from '@/server/investors/execution';

const maximumRunwayInput = 1_000_000;

const calculateRunwaySchema = z.strictObject({
    fundraisingAmount: z.number().check(z.gte(0), z.lte(maximumRunwayInput)),
    cashOnHand: z.number().check(z.gte(0), z.lte(maximumRunwayInput)),
    currencyCode: z.string().regex(/^[A-Z]{3}$/),
    monthlyOperatingExpenses: z.number().check(z.positive(), z.lte(maximumRunwayInput)),
    monthlyRevenue: z.number().check(z.gte(0), z.lte(maximumRunwayInput)),
});

export interface RunwayCalculationInput {
    fundraisingAmount: number;
    cashOnHand: number;
    currencyCode: string;
    monthlyOperatingExpenses: number;
    monthlyRevenue: number;
}

export interface RunwayCalculation {
    assumptions: RunwayCalculationInput;
    method: 'runway';
    runway: {
        cashFlowStatus: 'burning' | 'cash_generating';
        currentRunwayMonths: number | null;
        monthlyNetBurn: number;
        postFundraisingRunwayMonths: number | null;
    };
}

/**
 * Creates the deterministic runway calculation tool owned by this investor.
 *
 * @returns The runway investor tool.
 */
export function createCalculateRunwayTool(): InvestorTool {
    return createInvestorTool({
        description:
            'Calculate current and post-fundraising runway from explicit cash, expense, revenue, and capital assumptions. This deterministic tool does not research, validate, or infer assumptions.',
        execute: (input) => JSON.stringify(calculateRunway(input)),
        input: {
            jsonSchema: {
                type: 'object',
                properties: {
                    fundraisingAmount: {
                        maximum: maximumRunwayInput,
                        minimum: 0,
                        type: 'number',
                    },
                    cashOnHand: {
                        maximum: maximumRunwayInput,
                        minimum: 0,
                        type: 'number',
                    },
                    currencyCode: { pattern: '^[A-Z]{3}$', type: 'string' },
                    monthlyOperatingExpenses: {
                        exclusiveMinimum: 0,
                        maximum: maximumRunwayInput,
                        type: 'number',
                    },
                    monthlyRevenue: {
                        maximum: maximumRunwayInput,
                        minimum: 0,
                        type: 'number',
                    },
                },
                required: [
                    'fundraisingAmount',
                    'cashOnHand',
                    'currencyCode',
                    'monthlyOperatingExpenses',
                    'monthlyRevenue',
                ],
                additionalProperties: false,
            },
            name: 'calculate_runway_input',
        },
        name: 'calculate_runway',
        schema: calculateRunwaySchema,
    });
}

/**
 * Calculates runway from explicit cash-flow assumptions without researching or interpreting them.
 *
 * @param input Explicit cash, expense, revenue, and fundraising assumptions.
 * @returns Current and post-fundraising runway calculations with the assumptions used.
 */
export function calculateRunway(input: RunwayCalculationInput): RunwayCalculation {
    const monthlyNetBurn = Math.max(input.monthlyOperatingExpenses - input.monthlyRevenue, 0);
    const cashFlowStatus = monthlyNetBurn === 0 ? 'cash_generating' : 'burning';

    return {
        assumptions: { ...input },
        method: 'runway',
        runway: {
            cashFlowStatus,
            currentRunwayMonths:
                monthlyNetBurn === 0 ? null : roundMonths(input.cashOnHand / monthlyNetBurn),
            monthlyNetBurn: roundCurrency(monthlyNetBurn),
            postFundraisingRunwayMonths:
                monthlyNetBurn === 0
                    ? null
                    : roundMonths((input.cashOnHand + input.fundraisingAmount) / monthlyNetBurn),
        },
    };
}

function roundCurrency(value: number): number {
    return Math.round((value + Number.EPSILON) * 100) / 100;
}

function roundMonths(value: number): number {
    return Math.round((value + Number.EPSILON) * 100) / 100;
}
