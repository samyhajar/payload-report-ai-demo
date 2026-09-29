import type { AIProvider, ProviderMessage } from './providers/types'
import { systemPrompt } from './prompts/system'
import { tools, toolDefinitions } from './tools'
import type { ToolContext } from './tools/types'
import { safeError, CopilotError } from './errors'
import { log } from './log'
import { getAISchemaRegistry } from './schema/registry'
export type ChatInput = { messages: { role: 'user' | 'assistant'; content: string }[]; timezone: string; context?: { currentCollection: string; currentRecordId?: string } }
export type ChatEvent = { type: 'status'; message: string } | { type: 'card'; data: unknown } | { type: 'message'; content: string } | { type: 'error'; message: string }
const labels: Record<string,string> = { search_contacts: 'Searching contacts…', search_organizations: 'Searching organizations…', search_events: 'Searching events…', get_event: 'Reading event…', registration_statistics: 'Analyzing registrations…', generate_kpi_report: 'Preparing report…', create_event: 'Preparing event proposal…', create_task: 'Preparing task proposal…' }
export async function runCopilot(input: ChatInput, ctx: ToolContext, provider: AIProvider, emit: (event: ChatEvent) => void, signal?: AbortSignal) {
  const started = Date.now()
  ctx.registry ??= await getAISchemaRegistry(ctx.payload)
  if (!ctx.registry.settings.enabled) throw new CopilotError('The AI Assistant is disabled.', 403)
  const messages: ProviderMessage[] = [{ role: 'system', content: systemPrompt(input.timezone,input.context,ctx.registry) }, ...input.messages]
  log('request', { userId: ctx.user.id, messages: input.messages.length, context: input.context })
  for (let turn = 0; turn < 6; turn++) {
    emit({ type: 'status', message: 'Thinking…' })
    const answer = await provider.chat({ messages, tools: toolDefinitions, signal })
    messages.push(answer)
    if (!answer.tool_calls?.length) {
      emit({ type: 'message', content: answer.content || 'What would you like to explore?' })
      log('response', { elapsedMs: Date.now()-started, characters: answer.content.length })
      return
    }
    if (answer.tool_calls.length > 8) throw new CopilotError('The request is too broad. Please ask for fewer actions.')
    let proposal = false
    for (const call of answer.tool_calls) {
      const tool = tools.find(t => t.name === call.function.name)
      const start = Date.now()
      emit({ type: 'status', message: labels[call.function.name] || 'Checking request…' })
      let result: unknown
      try {
        if (!tool) throw new CopilotError('That tool is not available.')
        log('tool_requested', { name: tool.name, arguments: call.function.arguments })
        result = await tool.execute(call.function.arguments,ctx)
        emit({ type: 'card', data: result })
        if (tool.kind === 'write') proposal = true
        log('tool_result', { name: tool.name, elapsedMs: Date.now()-start, result })
      } catch (error) {
        result = { error: safeError(error).message }
        log('tool_error', { name: call.function.name, error: result })
      }
      messages.push({ role: 'tool', tool_name: call.function.name, content: JSON.stringify(result) })
    }
    if (proposal) { emit({ type: 'message', content: 'Review the details below. Nothing is saved until you confirm.' }); return }
  }
  throw new CopilotError('This request needs too many steps. Try narrowing your question.')
}
