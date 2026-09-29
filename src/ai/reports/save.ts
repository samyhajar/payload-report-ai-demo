import type { ToolContext } from '../tools/types'
import { access } from '../tools/types'
import { getReportDraft, removeReportDraft } from './store'

export async function saveReportDraft(ctx: ToolContext, draftId: string) {
  const report = getReportDraft(draftId, ctx.user.id)
  const saved = await ctx.payload.create({
    collection: 'ai-reports',
    data: { ...report, status: 'saved', owner: ctx.user.id, sourceCollections: report.sourceCollections.map(collection => ({ collection })) },
    ...access(ctx),
  })
  removeReportDraft(draftId, ctx.user.id)
  return { kind: 'created' as const, id: saved.id, title: saved.title, message: 'Report saved.', href: `/admin/collections/ai-reports/${saved.id}` }
}
