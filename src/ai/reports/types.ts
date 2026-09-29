import type { Period } from '../../lib/dates'

export type ReportMetric = {
  key: string
  label: string
  value: number | null
  previousValue?: number | null
  changeValue?: number | null
  changePercent?: number | null
  unit?: 'count' | 'percent' | 'currency' | 'number'
}

export type ReportSection = {
  heading: string
  markdown?: string
  structuredData?: Record<string, unknown> | unknown[] | string | number | boolean | null
}

export type StructuredReport = {
  title: string
  description?: string
  status: 'draft' | 'saved' | 'archived'
  reportType: string
  period?: Period
  comparisonPeriod?: Period
  sourceCollections: string[]
  filters?: Record<string, unknown>
  metrics: ReportMetric[]
  sections: ReportSection[]
  summary: string
  markdown: string
  structuredData?: Record<string, unknown>
  configuration?: Record<string, unknown>
  generatedAt: string
}

export type ReportPreviewData = {
  kind: 'kpi'
  draftId: string
  report: StructuredReport
  period: Period
  comparisonPeriod?: Period
  metrics: Record<string, number | null>
  previous?: Record<string, number | null>
  changes?: Record<string, { absolute: number | null; percentage: number | null }>
}
