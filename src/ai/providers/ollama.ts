import { z } from 'zod'
import { CopilotError } from '../errors'
import type { AIProvider, ProviderMessage } from './types'
const responseSchema = z.object({ message: z.object({ content: z.string().default(''), tool_calls: z.array(z.object({ function: z.object({ name: z.string(), arguments: z.record(z.string(), z.unknown()) }) })).optional() }) })
export class OllamaProvider implements AIProvider {
  constructor(private readonly config: { apiKey?: string; baseURL?: string; model?: string } = {}) {}
  async chat({ messages, tools, signal }: Parameters<AIProvider['chat']>[0]): Promise<ProviderMessage> {
    const apiKey = this.config.apiKey || process.env.OLLAMA_API_KEY
    if (!apiKey) throw new CopilotError('Ollama is not connected yet. Configure a credential in AI Assistant settings or OLLAMA_API_KEY on the server.', 503)
    const response = await fetch(`${(this.config.baseURL || process.env.OLLAMA_BASE_URL || 'https://ollama.com/api').replace(/\/$/, '')}/chat`, {
      method: 'POST', headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ model: this.config.model || process.env.OLLAMA_MODEL || 'gpt-oss:120b', messages, tools, stream: false }),
      signal: signal ? AbortSignal.any([signal, AbortSignal.timeout(60000)]) : AbortSignal.timeout(60000),
    })
    if (!response.ok) throw new CopilotError(response.status === 429 ? 'Ollama usage limit reached. Try again later.' : response.status === 401 ? 'Ollama could not authenticate. Check the server API key.' : 'The selected Ollama model is unavailable. Check OLLAMA_MODEL or try again.', response.status === 429 ? 429 : 503)
    const data = responseSchema.safeParse(await response.json())
    if (!data.success) throw new CopilotError('The model returned an invalid response. Please try again.', 502)
    return { role: 'assistant', ...data.data.message }
  }
}
