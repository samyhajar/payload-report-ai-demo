import { z } from 'zod'
import type { CollectionSlug, Where } from 'payload'
import { propose } from '../actions'
import { requireCollection, sanitizeRecord } from '../schema/registry'
import { access, defineTool, registry } from './types'

const slug = z.string().trim().regex(/^[a-z0-9][a-z0-9-_]*$/).max(100)
const recordID = z.union([z.string().trim().min(1).max(200), z.number().int().positive()])
const data = z.record(z.string(), z.unknown()).refine(value => Object.keys(value).length > 0 && Object.keys(value).length <= 50, 'Provide between 1 and 50 fields.')

export const listCollections = defineTool(
  'list_collections',
  'List the Payload collections and fields that this AI may read or change. Use this instead of guessing available data.',
  z.object({}).strict(),
  async (_, ctx) => {
    const current = await registry(ctx)
    return {
      kind: 'collections',
      collections: current.collections.filter(item => Object.values(item.capabilities).some(Boolean)),
    }
  },
)

export const searchCollection = defineTool(
  'search_collection',
  'Read records from any AI-enabled Payload collection discovered from the server schema. Optionally searches its visible text fields.',
  z.object({ collection: slug, query: z.string().trim().min(1).max(500).optional(), limit: z.number().int().min(1).max(20).default(10) }).strict(),
  async ({ collection, query, limit }, ctx) => {
    const current = await registry(ctx)
    const schema = requireCollection(current, collection, 'read')
    const searchable = schema.fields.filter(field => ['text', 'textarea', 'email'].includes(field.type))
    const where: Where | undefined = query && searchable.length ? { or: searchable.map(field => ({ [field.name]: { like: query } })) } : undefined
    const result = await ctx.payload.find({ collection: collection as CollectionSlug, where, limit, depth: 0, ...access(ctx) })
    return { kind: 'collectionRecords', collection, label: schema.label, total: result.totalDocs, records: result.docs.map(record => sanitizeRecord(schema, record as unknown as Record<string, unknown>)) }
  },
)

export const getRecord = defineTool(
  'get_record',
  'Get one record by ID from any AI-enabled Payload collection. Use current admin context for references such as “this record”.',
  z.object({ collection: slug, id: recordID }).strict(),
  async ({ collection, id }, ctx) => {
    const current = await registry(ctx)
    const schema = requireCollection(current, collection, 'read')
    const record = await ctx.payload.findByID({ collection: collection as CollectionSlug, id, depth: 0, ...access(ctx) })
    return { kind: 'record', collection, label: schema.label, record: sanitizeRecord(schema, record as unknown as Record<string, unknown>) }
  },
)

export const createRecord = defineTool(
  'create_record',
  'Prepare creation of a record in any AI-enabled Payload collection. Does NOT write until the user confirms in the UI.',
  z.object({ collection: slug, data }).strict(),
  (args, ctx) => propose('create_record', args, ctx),
  'write',
)

export const updateRecord = defineTool(
  'update_record',
  'Prepare an update to a record in any AI-enabled Payload collection. Does NOT write until the user confirms in the UI.',
  z.object({ collection: slug, id: recordID, data }).strict(),
  (args, ctx) => propose('update_record', args, ctx),
  'write',
)
