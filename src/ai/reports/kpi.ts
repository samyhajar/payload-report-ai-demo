import type { KPIMetrics } from '../../lib/analytics'
import type { Period } from '../../lib/dates'
import type { ReportMetric, StructuredReport } from './types'

export const kpiLabels: Record<keyof KPIMetrics, string> = {
  events: 'Events', registrations: 'Registrations', confirmedRegistrations: 'Confirmed',
  attendance: 'Attended', noShows: 'No-shows', cancellations: 'Cancellations',
  averageRegistrationsPerEvent: 'Registrations / event', attendanceRate: 'Attendance rate',
  averageAttendanceRate: 'Avg. attendance rate', capacityUtilization: 'Capacity utilization',
}
export const kpiRateKeys = new Set<keyof KPIMetrics>(['attendanceRate', 'averageAttendanceRate', 'capacityUtilization'])

function date(value: string) {
  const [year, month, day] = value.slice(0, 10).split('-').map(Number)
  return new Intl.DateTimeFormat('en', { dateStyle: 'medium', timeZone: 'UTC' }).format(new Date(Date.UTC(year, month - 1, day)))
}

export function reportMarkdown(report: StructuredReport) {
  const metricRows = report.metrics.map(metric => `| ${metric.label} | ${metric.value ?? '—'}${metric.unit === 'percent' && metric.value !== null ? '%' : ''} | ${metric.changeValue == null ? '—' : metric.changeValue > 0 ? `+${metric.changeValue}` : metric.changeValue} |`).join('\n')
  const sections = report.sections.map(section => `## ${section.heading}\n\n${section.markdown || ''}`).join('\n\n')
  return ['## Metrics', '| Metric | Value | Change |', '| --- | ---: | ---: |', metricRows, sections].filter(Boolean).join('\n')
}

export function buildKPIReport(period: Period, metrics: KPIMetrics, comparisonPeriod?: Period, previous?: KPIMetrics, changes?: Record<string, { absolute: number | null; percentage: number | null }>): StructuredReport {
  const reportMetrics = (Object.keys(metrics) as (keyof KPIMetrics)[]).map((key): ReportMetric => ({
    key, label: kpiLabels[key], value: metrics[key], previousValue: previous?.[key],
    changeValue: changes?.[key]?.absolute, changePercent: changes?.[key]?.percentage,
    unit: kpiRateKeys.has(key) ? 'percent' : key === 'averageRegistrationsPerEvent' ? 'number' : 'count',
  }))
  const report: StructuredReport = {
    title: `${date(period.from)} – ${date(new Date(Date.parse(period.to) - 1).toISOString())} performance report`,
    description: 'Events starting in the selected period and their registration performance.',
    status: 'draft', reportType: 'kpi', period, comparisonPeriod,
    sourceCollections: ['events', 'registrations'],
    filters: { eventStartDate: { from: period.from, to: period.to } },
    metrics: reportMetrics, sections: [],
    summary: 'A deterministic KPI report generated from Payload data.', markdown: '',
    structuredData: { metrics, previous, changes },
    configuration: { cohort: 'Events starting in the selected period and their registrations.' },
    generatedAt: new Date().toISOString(),
  }
  report.markdown = reportMarkdown(report)
  return report
}
