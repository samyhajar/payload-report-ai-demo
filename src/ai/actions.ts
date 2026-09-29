import { randomUUID } from 'node:crypto'
import type { PayloadRequest } from 'payload'
import { CopilotError } from './errors'
import { access, type ToolContext } from './tools/types'
import { createEventSchema, createTaskSchema } from './tools/schemas'
export type WriteName = 'create_event' | 'create_task'
export type Proposal = { kind: 'proposal'; id: number; nonce: string; tool: WriteName; arguments: Record<string, unknown>; expiresAt: string }
function canWrite(ctx: ToolContext) {
  if (!['admin','manager'].includes(ctx.user.role)) throw new CopilotError("You don't have permission to create CRM records. Ask an administrator for manager access.",403)
}
export async function propose(name: WriteName, args: unknown, ctx: ToolContext): Promise<Proposal> {
  canWrite(ctx)
  const data = name === 'create_event' ? createEventSchema.parse(args) : createTaskSchema.parse(args)
  const nonce = randomUUID(), expiresAt = new Date(Date.now()+15*60*1000).toISOString()
  // Privilege elevation is restricted to private workflow metadata, never CRM records.
  const record = await ctx.payload.create({ collection: 'copilot-actions', overrideAccess: true, data: { owner: ctx.user.id, tool: name, arguments: data, nonce, expiresAt, status: 'pending' } })
  return { kind: 'proposal', id: record.id, nonce, tool: name, arguments: data, expiresAt }
}
const globals = globalThis as typeof globalThis & { copilotLocks?: Map<number, Promise<unknown>> }
const locks = globals.copilotLocks ??= new Map()
export async function withActionLock<T>(id: number, fn: () => Promise<T>): Promise<T> {
  const previous = locks.get(id) ?? Promise.resolve()
  const next = previous.catch(() => undefined).then(fn)
  locks.set(id, next)
  try { return await next } finally { if (locks.get(id) === next) locks.delete(id) }
}
export async function decideAction(input: { id: number; nonce: string; decision: 'confirm' | 'cancel' }, ctx: ToolContext) {
  return withActionLock(input.id, async () => {
    const action = await ctx.payload.findByID({ collection: 'copilot-actions', id: input.id, depth: 0, overrideAccess: true })
    const owner = typeof action.owner === 'number' ? action.owner : action.owner.id
    if (owner !== ctx.user.id || action.nonce !== input.nonce) throw new CopilotError('This proposal belongs to another session or user.',403)
    if (action.status === 'completed') return action.result
    if (action.status === 'cancelled') throw new CopilotError('This proposal was cancelled. Ask for a new one.',409)
    if (input.decision === 'cancel') {
      await ctx.payload.update({ collection: 'copilot-actions', id: action.id, overrideAccess: true, data: { status: 'cancelled' } })
      return { kind: 'cancelled', message: 'Cancelled. No CRM record was created.' }
    }
    if (Date.parse(action.expiresAt) <= Date.now()) throw new CopilotError('This proposal expired. Ask me to prepare a new one.',409)
    canWrite(ctx)
    const transactionID = await ctx.payload.db.beginTransaction()
    if (!transactionID) throw new CopilotError('The database cannot start a safe write transaction. Please try again.',503)
    const req: Partial<PayloadRequest> = { ...ctx.req, transactionID, user: ctx.user }
    try {
      const result = await executeConfirmed(action.tool, action.arguments, String(action.id), { ...ctx, req })
      await ctx.payload.update({ collection: 'copilot-actions', id: action.id, overrideAccess: true, req, data: { status: 'completed', result } })
      await ctx.payload.db.commitTransaction(transactionID)
      return result
    } catch (error) { await ctx.payload.db.rollbackTransaction(transactionID); throw error }
  })
}
// Not exported: the authenticated confirmation endpoint is the sole entry to CRM writes.
async function executeConfirmed(name: WriteName, input: unknown, actionId: string, ctx: ToolContext) {
  if (name === 'create_event') {
    const { organizationId, ...data } = createEventSchema.parse(input)
    if (organizationId) await ctx.payload.findByID({ collection: 'organizations', id: organizationId, ...access(ctx) })
    const record = await ctx.payload.create({ collection: 'events', data: { ...data, organization: organizationId ? Number(organizationId) : undefined, status: 'planned', aiActionId: actionId }, ...access(ctx) })
    return { kind: 'created', title: record.title, id: record.id, href: `/admin/collections/events/${record.id}`, message: 'Event created successfully.' }
  }
  const { contactId, organizationId, eventId, ...data } = createTaskSchema.parse(input)
  if (contactId) await ctx.payload.findByID({ collection: 'contacts', id: contactId, ...access(ctx) })
  if (organizationId) await ctx.payload.findByID({ collection: 'organizations', id: organizationId, ...access(ctx) })
  if (eventId) await ctx.payload.findByID({ collection: 'events', id: eventId, ...access(ctx) })
  const record = await ctx.payload.create({ collection: 'tasks', data: { ...data, contact: contactId ? Number(contactId) : undefined, organization: organizationId ? Number(organizationId) : undefined, event: eventId ? Number(eventId) : undefined, assignedTo: ctx.user.id, aiActionId: actionId, status: 'open', priority: data.priority ?? 'medium' }, ...access(ctx) })
  return { kind: 'created', title: record.title, id: record.id, href: `/admin/collections/tasks/${record.id}`, message: 'Task created successfully.' }
}
