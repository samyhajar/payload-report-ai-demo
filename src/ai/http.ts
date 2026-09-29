import { getPayload } from 'payload'
import config from '@payload-config'
import { CopilotError, safeError } from './errors'
import type { ToolContext } from './tools/types'
export async function authenticatedContext(request: Request): Promise<ToolContext> {
  if (request.headers.get('origin') !== new URL(request.url).origin) throw new CopilotError('This request must come from the CRM admin.',403)
  const payload = await getPayload({ config })
  const { user } = await payload.auth({ headers: request.headers })
  if (!user) throw new CopilotError('Please sign in to use the AI Assistant.',401)
  return { payload, user }
}
export async function readBody(request: Request) {
  if (!request.headers.get('content-type')?.includes('application/json')) throw new CopilotError('Expected a JSON request.',415)
  const reader = request.body?.getReader()
  if (!reader) throw new CopilotError('The request is empty.')
  const chunks: Uint8Array[] = []; let size = 0
  for (;;) { const part = await reader.read(); if (part.done) break; size += part.value.length; if (size > 65000) { await reader.cancel(); throw new CopilotError('This conversation is too long. Start a new chat.',413) }; chunks.push(part.value) }
  try { return JSON.parse(Buffer.concat(chunks).toString('utf8')) as unknown } catch { throw new CopilotError('The request contains invalid JSON.') }
}
export function errorResponse(error: unknown) { const safe = safeError(error); return Response.json({ error: safe.message }, { status: safe.status }) }
const globals = globalThis as typeof globalThis & { copilotRate?: Map<number, { start: number; count: number }> }
const requests = globals.copilotRate ??= new Map()
export function rateLimit(id: number) {
  const now = Date.now()
  for (const [key,value] of requests) if (now-value.start > 60000) requests.delete(key)
  const entry = requests.get(id) ?? { start: now, count: 0 }; entry.count++; requests.set(id,entry)
  if (entry.count > 20) throw new CopilotError('Too many requests. Please wait a minute.',429)
}
