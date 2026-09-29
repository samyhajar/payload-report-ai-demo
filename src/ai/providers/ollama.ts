import { z } from 'zod'
import { CopilotError } from '../errors'
import type { AIProvider, ProviderMessage } from './types'
const responseSchema = z.object({ message: z.object({ content: z.string().default(''), tool_calls: z.array(z.object({ function: z.object({ name: z.string(), arguments: z.record(z.string(), z.unknown()) }) })).optional() }) })
export class OllamaProvider implements AIProvider {
  async chat({ messages, tools, signal }: Parameters<AIProvider['chat']>[0]): Promise<ProviderMessage> {
    if (!process.env.OLLAMA_API_KEY) throw new CopilotError('Ollama is not connected yet. Add OLLAMA_API_KEY to the project .env and restart the server.', 503)
    const response = await fetch(`${(process.env.OLLAMA_BASE_URL || 'https://ollama.com/api').replace(/\/$/, '')}/chat`, {
      method: 'POST', headers: { Authorization: `Bearer ${process.env.OLLAMA_API_KEY}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ model: process.env.OLLAMA_MODEL || 'gpt-oss:120b', messages, tools, stream: false }),
      signal: signal ? AbortSignal.any([signal, AbortSignal.timeout(60000)]) : AbortSignal.timeout(60000),
    })
    if (!response.ok) throw new CopilotError(response.status === 429 ? 'Ollama usage limit reached. Try again later.' : response.status === 401 ? 'Ollama could not authenticate. Check the server API key.' : 'The selected Ollama model is unavailable. Check OLLAMA_MODEL or try again.', response.status === 429 ? 429 : 503)
    const data = responseSchema.safeParse(await response.json())
    if (!data.success) throw new CopilotError('The model returned an invalid response. Please try again.', 502)
    return { role: 'assistant', ...data.data.message }
  }
}
