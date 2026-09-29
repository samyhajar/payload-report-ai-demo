export type ToolCall = { function: { name: string; arguments: Record<string, unknown> } }
export type ProviderMessage = { role: 'system' | 'user' | 'assistant' | 'tool'; content: string; tool_calls?: ToolCall[]; tool_name?: string }
export type ToolDefinition = { type: 'function'; function: { name: string; description: string; parameters: Record<string, unknown> } }
export interface AIProvider { chat(options: { messages: ProviderMessage[]; tools: ToolDefinition[]; signal?: AbortSignal }): Promise<ProviderMessage> }
