import { z } from 'zod'
import { authenticatedContext, errorResponse, readBody, rateLimit } from '@/ai/http'
import { decideAction } from '@/ai/actions'
export const runtime = 'nodejs'
const schema = z.object({ id: z.number().int().positive(), nonce: z.uuid(), decision: z.enum(['confirm','cancel']) }).strict()
export async function POST(request: Request) {
  try { const ctx = await authenticatedContext(request); rateLimit(ctx.user.id); return Response.json(await decideAction(schema.parse(await readBody(request)),ctx)) }
  catch (error) { return errorResponse(error) }
}
