export interface RegistrationRow { status: string; event: number | { id: number } }
export interface EventRow { id: number; capacity?: number | null }
export const round = (value: number) => Math.round(value * 100) / 100
const percent = (numerator: number, denominator: number): number | null => denominator ? round(numerator / denominator * 100) : null
export function registrationStats(rows: RegistrationRow[]) {
  const count = (status: string) => rows.filter(r => r.status === status).length
  const attended = count('attended'), noShows = count('no-show')
  return { totalRegistrations: rows.length, registered: count('registered'), confirmed: count('confirmed'), cancelled: count('cancelled'), attended, noShows,
    attendanceRate: percent(attended, attended + noShows) }
}
export function calculateKPI(events: EventRow[], rows: RegistrationRow[]) {
  const ids = new Set(events.map(e => e.id))
  const cohort = rows.filter(r => ids.has(typeof r.event === 'number' ? r.event : r.event.id))
  const stats = registrationStats(cohort)
  const rates = events.map(e => registrationStats(cohort.filter(r => (typeof r.event === 'number' ? r.event : r.event.id) === e.id)).attendanceRate).filter((n): n is number => n !== null)
  const capped = new Set(events.filter(e => e.capacity != null && e.capacity > 0).map(e => e.id))
  const activeCapped = cohort.filter(r => r.status !== 'cancelled' && capped.has(typeof r.event === 'number' ? r.event : r.event.id)).length
  return { events: events.length, registrations: stats.totalRegistrations, confirmedRegistrations: stats.confirmed, attendance: stats.attended,
    noShows: stats.noShows, cancellations: stats.cancelled, averageRegistrationsPerEvent: events.length ? round(cohort.length / events.length) : null,
    attendanceRate: stats.attendanceRate, averageAttendanceRate: rates.length ? round(rates.reduce((a,b) => a+b,0)/rates.length) : null,
    capacityUtilization: percent(activeCapped, events.reduce((n,e) => n + (e.capacity ?? 0), 0)) }
}
export type KPIMetrics = ReturnType<typeof calculateKPI>
export function compareMetrics(current: KPIMetrics, previous: KPIMetrics) {
  return Object.fromEntries((Object.keys(current) as (keyof KPIMetrics)[]).map(key => {
    const a = current[key], b = previous[key]
    return [key, { absolute: a === null || b === null ? null : round(a-b), percentage: a === null || b === null || b === 0 ? null : round((a-b)/Math.abs(b)*100) }]
  })) as Record<keyof KPIMetrics, { absolute: number | null; percentage: number | null }>
}
