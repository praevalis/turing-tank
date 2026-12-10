import { z } from 'zod';

import { createInvestorTool, type InvestorTool } from '@/server/investors/execution';

const maximumSwitchingCostInput = 1_000_000;

const calculateSwitchingCostSchema = z.strictObject({
    annualAlternativeCost: z.number().check(z.positive(), z.lte(maximumSwitchingCostInput)),
    currencyCode: z.string().regex(/^[A-Z]{3}$/),
    dataMigrationCost: z.number().check(z.gte(0), z.lte(maximumSwitchingCostInput)),
    downtimeCost: z.number().check(z.gte(0), z.lte(maximumSwitchingCostInput)),
    migrationCost: z.number().check(z.gte(0), z.lte(maximumSwitchingCostInput)),
    trainingCost: z.number().check(z.gte(0), z.lte(maximumSwitchingCostInput)),
});

export interface SwitchingCostCalculationInput {
    annualAlternativeCost: number;
    currencyCode: string;
    dataMigrationCost: number;
    downtimeCost: number;
    migrationCost: number;
    trainingCost: number;
}

export interface SwitchingCostCalculation {
    assumptions: SwitchingCostCalculationInput;
    method: 'switching_cost';
    switchingCost: {
        annualAlternativeCost: number;
        ratioToAnnualAlternativeCost: number;
        total: number;
    };
}

/**
 * Creates the deterministic switching-cost calculation tool owned by this investor.
 *
 * @returns The switching-cost investor tool.
 */
export function createCalculateSwitchingCostTool(): InvestorTool {
    return createInvestorTool({
        description:
            'Calculate explicit customer switching costs from migration, training, data migration, and downtime assumptions. This deterministic tool does not research, validate, or infer assumptions.',
        execute: (input) => JSON.stringify(calculateSwitchingCost(input)),
        input: {
            jsonSchema: {
                type: 'object',
                properties: {
                    annualAlternativeCost: {
                        exclusiveMinimum: 0,
                        maximum: maximumSwitchingCostInput,
                        type: 'number',
                    },
                    currencyCode: { pattern: '^[A-Z]{3}$', type: 'string' },
                    dataMigrationCost: {
                        maximum: maximumSwitchingCostInput,
                        minimum: 0,
                        type: 'number',
                    },
                    downtimeCost: {
                        maximum: maximumSwitchingCostInput,
                        minimum: 0,
                        type: 'number',
                    },
                    migrationCost: {
                        maximum: maximumSwitchingCostInput,
                        minimum: 0,
                        type: 'number',
                    },
                    trainingCost: {
                        maximum: maximumSwitchingCostInput,
                        minimum: 0,
                        type: 'number',
                    },
                },
                required: [
                    'annualAlternativeCost',
                    'currencyCode',
                    'dataMigrationCost',
                    'downtimeCost',
                    'migrationCost',
                    'trainingCost',
                ],
                additionalProperties: false,
            },
            name: 'calculate_switching_cost_input',
        },
        name: 'calculate_switching_cost',
        schema: calculateSwitchingCostSchema,
    });
}

/**
 * Calculates explicit switching costs without researching or interpreting assumptions.
 *
 * @param input Explicit replacement-cost assumptions.
 * @returns The calculated switching cost and the assumptions used.
 */
export function calculateSwitchingCost(
    input: SwitchingCostCalculationInput,
): SwitchingCostCalculation {
    const total =
        input.dataMigrationCost + input.downtimeCost + input.migrationCost + input.trainingCost;

    return {
        assumptions: { ...input },
        method: 'switching_cost',
        switchingCost: {
            annualAlternativeCost: roundCurrency(input.annualAlternativeCost),
            ratioToAnnualAlternativeCost: roundRatio(total / input.annualAlternativeCost),
            total: roundCurrency(total),
        },
    };
}

function roundCurrency(value: number): number {
    return Math.round((value + Number.EPSILON) * 100) / 100;
}

function roundRatio(value: number): number {
    return Math.round((value + Number.EPSILON) * 10_000) / 10_000;
}
