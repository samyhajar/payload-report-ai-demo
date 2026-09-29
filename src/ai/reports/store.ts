import { randomUUID } from 'node:crypto'
import { CopilotError } from '../errors'
import type { StructuredReport } from './types'

type Draft = { ownerId: number; report: StructuredReport; expiresAt: number }
const globalStore = globalThis as typeof globalThis & { assistantReportDrafts?: Map<string, Draft> }
const drafts = globalStore.assistantReportDrafts ??= new Map<string, Draft>()
const lifetime = 60 * 60 * 1000

function prune() {
  const now = Date.now()
  for (const [id, draft] of drafts) if (draft.expiresAt <= now) drafts.delete(id)
}

export function createReportDraft(ownerId: number, report: StructuredReport) {
  prune()
  const id = randomUUID()
  drafts.set(id, { ownerId, report, expiresAt: Date.now() + lifetime })
  return { id, report }
}

export function getReportDraft(id: string, ownerId: number) {
  prune()
  const draft = drafts.get(id)
  if (!draft || draft.ownerId !== ownerId) throw new CopilotError('This report draft expired or belongs to another user.', 404)
  return draft.report
}

export function updateReportDraft(id: string, ownerId: number, update: (report: StructuredReport) => StructuredReport) {
  const report = update(getReportDraft(id, ownerId))
  drafts.set(id, { ownerId, report, expiresAt: Date.now() + lifetime })
  return report
}

export function setReportNarrative(id: string, ownerId: number, narrative: string) {
  if (!narrative.trim()) return
  updateReportDraft(id, ownerId, report => ({ ...report, summary: narrative.trim().slice(0, 5000) }))
}

export function removeReportDraft(id: string, ownerId: number) {
  getReportDraft(id, ownerId)
  drafts.delete(id)
}
