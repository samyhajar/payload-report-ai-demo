import type { AIProvider, ProviderMessage } from './providers/types'
import { systemPrompt } from './prompts/system'
import { tools, toolDefinitions } from './tools'
import type { ToolContext } from './tools/types'
import { safeError, CopilotError } from './errors'
import { log } from './log'
import { getAISchemaRegistry } from './schema/registry'
import { setReportNarrative } from './reports/store'
export type ChatInput = { messages: { role: 'user' | 'assistant'; content: string }[]; timezone: string; context?: { currentCollection: string; currentRecordId?: string } }
export type ChatEvent = { type: 'status'; message: string } | { type: 'card'; data: unknown } | { type: 'message'; content: string; format?: 'markdown' } | { type: 'error'; message: string }
const labels: Record<string,string> = { search_contacts: 'Searching contacts…', search_organizations: 'Searching organizations…', search_events: 'Searching events…', get_event: 'Reading event…', registration_statistics: 'Analyzing registrations…', generate_kpi_report: 'Preparing report…', modify_report: 'Updating report…', list_reports: 'Finding reports…', get_report: 'Opening report…', create_event: 'Preparing event proposal…', create_task: 'Preparing task proposal…' }

export function messageAfterStructuredResult(content: string) {
  const clean = content.trim()
  if (!clean) return 'The structured result is ready below.'
  const looksDetailed = clean.length > 220 || /(^|\n)\s*(?:[-*]|\d+\.)\s/m.test(clean) || /\|.+\|/.test(clean) || (clean.match(/\d/g)?.length ?? 0) > 8
  return looksDetailed ? 'The structured result is ready below.' : clean
}
export async function runCopilot(input: ChatInput, ctx: ToolContext, provider: AIProvider, emit: (event: ChatEvent) => void, signal?: AbortSignal) {
  const started = Date.now()
  ctx.registry ??= await getAISchemaRegistry(ctx.payload)
  if (!ctx.registry.settings.enabled) throw new CopilotError('The AI Assistant is disabled.', 403)
  const messages: ProviderMessage[] = [{ role: 'system', content: systemPrompt(input.timezone,input.context,ctx.registry) }, ...input.messages]
  let hasStructuredResult = false
  const reportDraftIds = new Set<string>()
  log('request', { userId: ctx.user.id, messages: input.messages.length, context: input.context })
  for (let turn = 0; turn < 6; turn++) {
    emit({ type: 'status', message: 'Thinking…' })
    const answer = await provider.chat({ messages, tools: toolDefinitions, signal })
    messages.push(answer)
    if (!answer.tool_calls?.length) {
      for (const id of reportDraftIds) setReportNarrative(id, ctx.user.id, answer.content)
      emit({ type: 'message', content: hasStructuredResult ? messageAfterStructuredResult(answer.content) : answer.content || 'What would you like to explore?', format: 'markdown' })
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
        hasStructuredResult = true
        if (result && typeof result === 'object' && 'draftId' in result && typeof result.draftId === 'string') reportDraftIds.add(result.draftId)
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
