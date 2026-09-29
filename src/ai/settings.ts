import type { Payload } from 'payload'

export type AIOperation = 'read' | 'create' | 'update' | 'delete'
export type AICollectionAccess = {
  collection: string
  enabled: boolean
  read: boolean
  create: boolean
  update: boolean
  delete: boolean
  exposedFields: string[]
}
export type AISettings = {
  enabled: boolean
  assistantName: string
  organizationName: string
  showFloatingButton: boolean
  welcomeMessage: string
  provider: { id: string; model: string; baseURL: string; apiKey?: string }
  access: Map<string, AICollectionAccess>
}

const bool = (value: unknown, fallback = false) => typeof value === 'boolean' ? value : fallback
const text = (value: unknown, fallback = '') => typeof value === 'string' && value.trim() ? value.trim() : fallback

export function resolveAssistantName(input: { assistantName?: unknown; organizationName?: unknown }) {
  const custom = text(input.assistantName)
  if (custom) return custom
  const organization = text(input.organizationName)
  return organization ? `${organization} Assistant` : 'AI Assistant'
}

export async function getAISettings(payload: Payload): Promise<AISettings> {
  const raw = await payload.findGlobal({ slug: 'ai-assistant', overrideAccess: true }) as unknown as Record<string, unknown>
  const rows = Array.isArray(raw.collectionAccess) ? raw.collectionAccess : []
  const access = new Map<string, AICollectionAccess>()
  for (const value of rows) {
    if (!value || typeof value !== 'object') continue
    const row = value as Record<string, unknown>
    const collection = text(row.collection)
    if (!collection || access.has(collection)) continue
    access.set(collection, {
      collection,
      enabled: bool(row.enabled),
      read: bool(row.read),
      create: bool(row.create),
      update: bool(row.update),
      delete: bool(row.delete),
      exposedFields: text(row.exposedFields).split(',').map(item => item.trim()).filter(Boolean),
    })
  }
  return {
    enabled: bool(raw.enabled, true),
    assistantName: resolveAssistantName(raw),
    organizationName: text(raw.organizationName),
    showFloatingButton: bool(raw.showFloatingButton, true),
    welcomeMessage: text(raw.welcomeMessage, 'How can I help you?'),
    provider: {
      id: text(raw.provider, 'ollama'),
      model: text(raw.model, process.env.OLLAMA_MODEL || 'gpt-oss:120b'),
      baseURL: text(raw.baseURL, process.env.OLLAMA_BASE_URL || 'https://ollama.com/api'),
      apiKey: text(raw.apiKey, process.env.OLLAMA_API_KEY),
    },
    access,
  }
}

export function publicAISettings(settings: AISettings) {
  return {
    enabled: settings.enabled,
    assistantName: settings.assistantName,
    organizationName: settings.organizationName,
    showFloatingButton: settings.showFloatingButton,
    welcomeMessage: settings.welcomeMessage,
    provider: { id: settings.provider.id, model: settings.provider.model, configured: Boolean(settings.provider.apiKey) },
  }
}
