import { Annotation } from '@langchain/langgraph';

/** Authenticated invocation context shared by the session and investor graphs. */
export const graphRuntimeContext = Annotation.Root({
    userId: Annotation<string>(),
});

export type GraphRuntimeContext = typeof graphRuntimeContext.State;
