import { z } from 'zod'
// Require explicit offsets: never let a server's local timezone reinterpret user intent.
export const instant = z.iso.datetime({ offset: true })
export const periodSchema = z.object({ from: instant, to: instant }).strict().refine(
  ({ from, to }) => Date.parse(from) < Date.parse(to), 'Period end must be after its start.',
)
export type Period = z.infer<typeof periodSchema>
export function monthPeriod(now = new Date(), offset = 0): Period {
  return { from: new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + offset, 1)).toISOString(), to: new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + offset + 1, 1)).toISOString() }
}
export function inPeriod(value: string, period: Period) { return Date.parse(value) >= Date.parse(period.from) && Date.parse(value) < Date.parse(period.to) }
export function dateContext(timezone: string, now = new Date()) {
  return { now: now.toISOString(), timezone, localDateTime: new Intl.DateTimeFormat('en-GB', { timeZone: timezone, dateStyle: 'full', timeStyle: 'long' }).format(now) }
}
