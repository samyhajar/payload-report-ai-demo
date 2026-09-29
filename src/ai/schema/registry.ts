import type { CollectionConfig, Field, Payload } from 'payload'
import { CopilotError } from '../errors'
import { getAISettings, type AICollectionAccess, type AIOperation, type AISettings } from '../settings'

export type AIFieldSchema = {
  name: string
  label?: string
  type: string
  required?: boolean
  relationTo?: string | string[]
}
export type AICollectionSchema = {
  slug: string
  label: string
  titleField?: string
  fields: AIFieldSchema[]
  capabilities: Record<AIOperation, boolean>
}
export type AISchemaRegistry = { collections: AICollectionSchema[]; settings: AISettings }

const sensitiveName = /(password|secret|token|credential|api[-_]?key|salary|private|internal|metadata)/i
const supportedTypes = new Set(['text', 'textarea', 'email', 'number', 'date', 'checkbox', 'select', 'relationship', 'json', 'code', 'radio'])
const title = (value: unknown, fallback: string) => typeof value === 'string' ? value : fallback
const humanize = (value: string) => value.replace(/[-_]/g, ' ').replace(/\b\w/g, letter => letter.toUpperCase())

function flattenFields(fields: Field[], prefix = ''): AIFieldSchema[] {
  const result: AIFieldSchema[] = []
  for (const field of fields) {
    if ('name' in field && typeof field.name === 'string') {
      const name = prefix ? `${prefix}.${field.name}` : field.name
      const hidden = Boolean(field.admin && 'hidden' in field.admin && field.admin.hidden === true)
      if (!hidden && !sensitiveName.test(name) && supportedTypes.has(field.type)) {
        result.push({
          name,
          label: title(field.label, humanize(field.name)),
          type: field.type,
          required: 'required' in field ? Boolean(field.required) : undefined,
          relationTo: field.type === 'relationship' || field.type === 'upload' ? field.relationTo : undefined,
        })
      }
      if ('fields' in field && Array.isArray(field.fields)) result.push(...flattenFields(field.fields, name))
    } else if ('fields' in field && Array.isArray(field.fields)) result.push(...flattenFields(field.fields, prefix))
    else if ('tabs' in field && Array.isArray(field.tabs)) for (const tab of field.tabs) result.push(...flattenFields(tab.fields, prefix))
  }
  return result
}

function collectionLabel(config: CollectionConfig) {
  const plural = config.labels?.plural
  return title(plural, humanize(config.slug))
}

function normalizeCollection(config: CollectionConfig, policy?: AICollectionAccess): AICollectionSchema {
  const discovered = flattenFields(config.fields)
  const allowlist = new Set(policy?.exposedFields ?? [])
  const fields = allowlist.size ? discovered.filter(field => allowlist.has(field.name)) : discovered
  const enabled = Boolean(policy?.enabled)
  return {
    slug: config.slug,
    label: collectionLabel(config),
    titleField: config.admin?.useAsTitle,
    fields,
    capabilities: {
      read: enabled && Boolean(policy?.read),
      create: enabled && Boolean(policy?.create),
      update: enabled && Boolean(policy?.update),
      delete: enabled && Boolean(policy?.delete),
    },
  }
}

export async function getAISchemaRegistry(payload: Payload): Promise<AISchemaRegistry> {
  const settings = await getAISettings(payload)
  const collections = payload.config.collections.map(config => normalizeCollection(config, settings.access.get(config.slug)))
  return { collections, settings }
}

export function requireCollection(registry: AISchemaRegistry, slug: string, operation: AIOperation) {
  if (!registry.settings.enabled) throw new CopilotError('The AI Assistant is disabled.', 403)
  const schema = registry.collections.find(item => item.slug === slug)
  if (!schema || !schema.capabilities[operation]) throw new CopilotError(`AI ${operation} access is not enabled for ${slug}.`, 403)
  return schema
}

export function sanitizeRecord(schema: AICollectionSchema, record: Record<string, unknown>) {
  const result: Record<string, unknown> = { id: record.id }
  for (const field of schema.fields) if (Object.prototype.hasOwnProperty.call(record, field.name)) result[field.name] = record[field.name]
  return result
}

export function validateMutationFields(schema: AICollectionSchema, data: Record<string, unknown>) {
  const allowed = new Set(schema.fields.map(field => field.name))
  const invalid = Object.keys(data).filter(key => !allowed.has(key) || key.includes('.'))
  if (invalid.length) throw new CopilotError(`These fields are not available to the AI: ${invalid.join(', ')}.`, 403)
  return data
}
