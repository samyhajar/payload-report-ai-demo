import { z } from 'zod'
import type { Payload, PayloadRequest } from 'payload'
import type { User } from '../../payload-types'
import { getAISchemaRegistry, type AISchemaRegistry } from '../schema/registry'
export type ToolContext = { payload: Payload; user: User; req?: Partial<PayloadRequest>; registry?: AISchemaRegistry }
export function defineTool<S extends z.ZodType>(name: string, description: string, schema: S, execute: (args: z.infer<S>, context: ToolContext) => Promise<unknown>, kind: 'read' | 'write' = 'read') {
  return { name, description, schema, kind, execute: (args: unknown, context: ToolContext) => execute(schema.parse(normalizeOptional(schema, args)), context) }
}
export type Tool = ReturnType<typeof defineTool>
export const access = (ctx: ToolContext) => ({ user: ctx.user, overrideAccess: false as const, req: ctx.req })
export async function registry(ctx: ToolContext) {
  return ctx.registry ??= await getAISchemaRegistry(ctx.payload)
}

export function normalizeOptional(schema: z.ZodType, input: unknown): unknown {
  if (!input || typeof input !== 'object' || Array.isArray(input)) return input
  const json = z.toJSONSchema(schema)
  const required = new Set(json.required ?? [])
  const known = new Set(Object.keys(json.properties ?? {}))
  return Object.fromEntries(Object.entries(input).filter(([key,value]) => !known.has(key) || required.has(key) || (value !== '' && value !== null)))
}
