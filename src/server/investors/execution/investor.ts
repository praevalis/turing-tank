import type { BaseMessage } from '@langchain/core/messages';

import type { InvestorExecutionContext } from './context';
import type { InvestorTool } from './investor-tool';

/** Investor implementation supplied to the reusable LangGraph subgraph. */
export interface Investor {
    key: string;
    tools: ReadonlyArray<InvestorTool>;
    buildMessages(context: InvestorExecutionContext): ReadonlyArray<BaseMessage>;
}
