import { z } from 'zod'
import { instant, periodSchema } from '../../lib/dates'
const text = z.string().trim().min(1).max(500)
const id = z.string().regex(/^[1-9]\d*$/, 'Use a positive numeric record ID.')
export const searchContactsSchema = z.object({ query: text.optional(), organization: text.optional(), status: z.enum(['active','inactive','lead']).optional() }).strict()
export const searchOrganizationsSchema = z.object({ query: text.optional(), status: z.enum(['active','inactive','prospect']).optional(), withoutContacts: z.boolean().optional() }).strict()
export const searchEventsSchema = z.object({ query: text.optional(), from: instant.optional(), to: instant.optional(), status: z.enum(['draft','planned','completed','cancelled']).optional() }).strict().refine(v => !v.from || !v.to || Date.parse(v.from) < Date.parse(v.to), 'End must be after start.')
export const getEventSchema = z.object({ eventId: id }).strict()
export const createEventSchema = z.object({ title: text.max(160), description: text.max(5000).optional(), startDate: instant, endDate: instant.optional(), location: text.optional(), capacity: z.number().int().positive().max(1000000).optional(), organizationId: id.optional() }).strict().refine(v => !v.endDate || Date.parse(v.endDate) > Date.parse(v.startDate), 'Event end must be after start.')
export const createTaskSchema = z.object({ title: text.max(160), description: z.string().max(5000).optional(), dueDate: instant.optional(), priority: z.enum(['low','medium','high']).optional(), contactId: id.optional(), organizationId: id.optional(), eventId: id.optional() }).strict()
export const registrationStatisticsSchema = z.object({ from: instant, to: instant, eventId: id.optional() }).strict().refine(v => Date.parse(v.from) < Date.parse(v.to), 'End must be after start.')
export const generateKPIReportSchema = z.object({ period: periodSchema, comparisonPeriod: periodSchema.optional() }).strict()
