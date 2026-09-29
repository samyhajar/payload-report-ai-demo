import { z } from 'zod'
import { authenticatedContext, errorResponse, readBody, rateLimit } from '@/ai/http'
import { saveReportDraft } from '@/ai/reports/save'

export const runtime = 'nodejs'
const schema = z.object({ draftId: z.string().uuid() }).strict()

export async function POST(request: Request) {
  try {
    const ctx = await authenticatedContext(request)
    rateLimit(ctx.user.id)
    const { draftId } = schema.parse(await readBody(request))
    return Response.json(await saveReportDraft(ctx, draftId))
  } catch (error) {
    return errorResponse(error)
  }
}
