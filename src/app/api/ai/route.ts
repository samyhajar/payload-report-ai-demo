import { z } from 'zod'
import { authenticatedContext, errorResponse, readBody, rateLimit } from '@/ai/http'
import { runCopilot } from '@/ai/orchestrator'
import { OllamaProvider } from '@/ai/providers/ollama'
import { safeError } from '@/ai/errors'
export const runtime = 'nodejs'
const schema = z.object({
  messages: z.array(z.object({ role: z.enum(['user','assistant']), content: z.string().min(1).max(6000) }).strict()).min(1).max(40),
  timezone: z.string().max(80).refine(v => { try { new Intl.DateTimeFormat('en', { timeZone: v }); return true } catch { return false } }),
  context: z.object({ currentCollection: z.enum(['events','contacts','organizations','tasks','registrations']), currentRecordId: z.string().regex(/^[1-9]\d*$/).optional() }).strict().optional(),
}).strict()
export async function POST(request: Request) {
  try {
    const ctx = await authenticatedContext(request)
    rateLimit(ctx.user.id)
    const input = schema.parse(await readBody(request))
    const encoder = new TextEncoder()
    const stream = new ReadableStream({ async start(controller) {
      const emit = (event: unknown) => { if (!request.signal.aborted) controller.enqueue(encoder.encode(JSON.stringify(event)+'\n')) }
      try { await runCopilot(input, ctx, new OllamaProvider(), emit, request.signal) }
      catch (error) { emit({ type: 'error', message: safeError(error).message }) }
      finally { controller.close() }
    } })
    return new Response(stream, { headers: { 'Content-Type': 'application/x-ndjson', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' } })
  } catch (error) { return errorResponse(error) }
}
