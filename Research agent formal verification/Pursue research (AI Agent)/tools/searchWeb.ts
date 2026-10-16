import { anthropic } from "@ai-sdk/anthropic";

// Provider-executed web search: Anthropic runs the search server-side and feeds
// results straight into the model's context.
export default anthropic.tools.webSearch_20250305({ maxUses: 8 });
