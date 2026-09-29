import { authenticatedContext, errorResponse } from '@/ai/http'
import { getAISettings, publicAISettings } from '@/ai/settings'

export const runtime = 'nodejs'

export async function POST(request: Request) {
  try {
    const ctx = await authenticatedContext(request)
    return Response.json(publicAISettings(await getAISettings(ctx.payload)), { headers: { 'Cache-Control': 'no-store' } })
  } catch (error) {
    return errorResponse(error)
  }
}
