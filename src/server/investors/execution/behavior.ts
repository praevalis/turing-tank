/** Shared contract for the private behavior policy supplied by an investor module. */
export interface InvestorBehavior {
    blindSpots: ReadonlyArray<string>;
    dealBreakers: ReadonlyArray<string>;
    evidenceStandards: {
        insufficient: ReadonlyArray<string>;
        preferred: ReadonlyArray<string>;
        required: ReadonlyArray<string>;
    };
    interactionPolicy: {
        rules: ReadonlyArray<string>;
        style: string;
    };
    positionChangeTriggers: ReadonlyArray<string>;
    priorities: ReadonlyArray<string>;
    recurringQuestions: ReadonlyArray<string>;
    thesis: string;
    uncertaintyTolerance: string;
}
