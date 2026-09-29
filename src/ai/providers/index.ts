import { CopilotError } from '../errors'
import type { AISettings } from '../settings'
import type { AIProvider } from './types'
import { OllamaProvider } from './ollama'

export function createProvider(settings: AISettings): AIProvider {
  if (settings.provider.id === 'ollama') return new OllamaProvider(settings.provider)
  throw new CopilotError(`Provider ${settings.provider.id} is not available in this installation.`, 503)
}
