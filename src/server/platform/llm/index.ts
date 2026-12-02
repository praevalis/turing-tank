export { getModelGateway } from './composition';
export {
    ModelAttemptError,
    ModelConfigurationInvalidError,
    ModelInternalFailureError,
    ModelUnavailableError,
} from './errors';
export type { ModelClient } from './ports/model-client';
export type { ModelGateway } from './ports/model-gateway';
export type {
    ModelAttempt,
    ModelAttemptOutcome,
    ModelCapabilities,
    ModelFailureDetails,
    ModelFailureReason,
    ModelGatewayOptions,
    ModelMessage,
    ModelOutputDefinition,
    ModelOutputSchema,
    ModelRequest,
    ModelResponse,
    ModelResult,
    ModelUsage,
    StructuredModelRequest,
} from './types';
