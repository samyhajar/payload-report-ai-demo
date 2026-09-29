import { ZodError } from 'zod'
export class CopilotError extends Error { constructor(message: string, public status = 400) { super(message) } }
export function safeError(error: unknown): { message: string; status: number } {
  if (error instanceof CopilotError) return { message: error.message, status: error.status }
  if (error instanceof ZodError) return { message: `Please check the details: ${error.issues.map(i => `${i.path.join('.')}: ${i.message}`).join('; ')}`, status: 400 }
  const e = error as { name?: string; status?: number }
  if (e?.name === 'TimeoutError' || e?.name === 'AbortError') return { message: 'The request timed out. Please try again.', status: 504 }
  if (e?.status === 403 || e?.status === 401) return { message: "You don't have permission to perform this operation.", status: 403 }
  if (e?.name === 'ValidationError') return { message: 'Payload could not save these details. Check dates and linked records, then prepare a new proposal.', status: 400 }
  return { message: 'The CRM is temporarily unavailable. Please try again shortly.', status: 503 }
}
