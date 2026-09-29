import type { Where } from 'payload'
import { calculateKPI, compareMetrics, registrationStats } from '../../lib/analytics'
import type { Period } from '../../lib/dates'
import { CopilotError } from '../errors'
import { requireCollection, sanitizeRecord } from '../schema/registry'
import { access, defineTool, registry, type ToolContext } from './types'
import * as schemas from './schemas'
export async function allRegistrations(ctx: ToolContext, where: Where) {
  requireCollection(await registry(ctx), 'registrations', 'read')
  const first = await ctx.payload.find({ collection: 'registrations', where, limit: 10000, depth: 0, ...access(ctx) })
  if (first.hasNextPage) throw new CopilotError('This report exceeds the prototype limit of 10,000 registrations. Choose a smaller period.')
  return first.docs
}
export const searchContacts = defineTool('search_contacts', 'Find contacts by name, email, organization name, or status. Returns up to 20 clickable matches and total count.', schemas.searchContactsSchema, async (args, ctx) => {
  requireCollection(await registry(ctx), 'contacts', 'read')
  const and: Where[] = []
  if (args.query) and.push({ and: args.query.split(/\s+/).map((word): Where => ({ or: [{ firstName: { like: word } }, { lastName: { like: word } }, { email: { like: word } }] })) })
  if (args.organization) and.push({ 'organization.name': { like: args.organization } })
  if (args.status) and.push({ status: { equals: args.status } })
  const result = await ctx.payload.find({ collection: 'contacts', where: { and }, limit: 20, depth: 1, ...access(ctx) })
  return { kind: 'records', total: result.totalDocs, records: result.docs.map(d => ({ id: d.id, title: `${d.firstName} ${d.lastName}`, subtitle: [d.jobTitle, typeof d.organization === 'object' ? d.organization?.name : ''].filter(Boolean).join(' · '), email: d.email, href: `/admin/collections/contacts/${d.id}` })) }
})
export const searchOrganizations = defineTool('search_organizations', 'Search organizations; optionally find organizations without any contact person.', schemas.searchOrganizationsSchema, async (args, ctx) => {
  requireCollection(await registry(ctx), 'organizations', 'read')
  const and: Where[] = []
  if (args.query) and.push({ name: { like: args.query } })
  if (args.status) and.push({ status: { equals: args.status } })
  if (args.withoutContacts) {
    const contacts = await ctx.payload.find({ collection: 'contacts', depth: 0, limit: 10000, ...access(ctx) })
    if (contacts.hasNextPage) throw new CopilotError('Too many contacts for this prototype query.')
    const linked = contacts.docs.map(c => c.organization).filter((id): id is number => typeof id === 'number')
    if (linked.length) and.push({ id: { not_in: linked } })
  }
  const result = await ctx.payload.find({ collection: 'organizations', where: { and }, limit: 20, ...access(ctx) })
  return { kind: 'records', total: result.totalDocs, records: result.docs.map(d => ({ id: d.id, title: d.name, subtitle: `${d.type ?? ''} · ${d.status}`, href: `/admin/collections/organizations/${d.id}` })) }
})
export const searchEvents = defineTool('search_events', 'Search events by title, date range or status.', schemas.searchEventsSchema, async (args, ctx) => {
  requireCollection(await registry(ctx), 'events', 'read')
  const and: Where[] = []
  if (args.query) and.push({ title: { like: args.query } })
  if (args.from) and.push({ startDate: { greater_than_equal: args.from } })
  if (args.to) and.push({ startDate: { less_than: args.to } })
  if (args.status) and.push({ status: { equals: args.status } })
  const result = await ctx.payload.find({ collection: 'events', where: { and }, limit: 20, sort: 'startDate', ...access(ctx) })
  return { kind: 'records', total: result.totalDocs, records: result.docs.map(d => ({ id: d.id, title: d.title, subtitle: `${d.startDate} · ${d.status}`, href: `/admin/collections/events/${d.id}` })) }
})
export const getEvent = defineTool('get_event', 'Get an event and deterministic lifetime registration statistics. Use for contextual questions without a date range.', schemas.getEventSchema, async ({ eventId }, ctx) => {
  const eventSchema = requireCollection(await registry(ctx), 'events', 'read')
  const event = await ctx.payload.findByID({ collection: 'events', id: eventId, depth: 0, ...access(ctx) })
  const rows = await allRegistrations(ctx, { event: { equals: eventId } })
  return { kind: 'event', event: sanitizeRecord(eventSchema, event as unknown as Record<string, unknown>), stats: registrationStats(rows), href: `/admin/collections/events/${event.id}` }
})
export const registrationStatistics = defineTool('registration_statistics', 'Deterministic registration activity by registrationDate in [from,to); optionally filter one event.', schemas.registrationStatisticsSchema, async ({ from, to, eventId }, ctx) => {
  const and: Where[] = [{ registrationDate: { greater_than_equal: from } }, { registrationDate: { less_than: to } }]
  if (eventId) and.push({ event: { equals: eventId } })
  return { kind: 'statistics', period: { from, to }, stats: registrationStats(await allRegistrations(ctx, { and })) }
})
async function kpi(period: Period, ctx: ToolContext) {
  requireCollection(await registry(ctx), 'events', 'read')
  const events = await ctx.payload.find({ collection: 'events', where: { and: [{ startDate: { greater_than_equal: period.from } }, { startDate: { less_than: period.to } }] }, depth: 0, limit: 10000, ...access(ctx) })
  if (events.hasNextPage) throw new CopilotError('Too many events for one report. Choose a smaller period.')
  const rows = events.docs.length ? await allRegistrations(ctx, { event: { in: events.docs.map(e => e.id) } }) : []
  return calculateKPI(events.docs, rows)
}
export const generateKPIReport = defineTool('generate_kpi_report', 'Generate a rich KPI report for events starting in the period, with optional comparison. All metrics and changes are computed in code.', schemas.generateKPIReportSchema, async ({ period, comparisonPeriod }, ctx) => {
  const current = await kpi(period, ctx)
  const previous = comparisonPeriod ? await kpi(comparisonPeriod, ctx) : undefined
  return { kind: 'kpi', period, comparisonPeriod, metrics: current, previous, changes: previous ? compareMetrics(current, previous) : undefined }
})
