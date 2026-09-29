'use client'
import { useFormFields } from '@payloadcms/ui'
import { Markdown } from '../Markdown'

type FieldState = { value?: unknown }
const value = (fields: Record<string, FieldState>, path: string) => fields[path]?.value

export function ReportPreview() {
  const fields = useFormFields(([current]) => current as Record<string, FieldState>)
  const title = String(value(fields, 'title') || 'Untitled report')
  const status = String(value(fields, 'status') || 'draft')
  const reportType = String(value(fields, 'reportType') || 'general')
  const summary = String(value(fields, 'summary') || '')
  const markdown = String(value(fields, 'markdown') || '')
  const from = value(fields, 'period.from'), to = value(fields, 'period.to')
  const generatedAt = value(fields, 'generatedAt')
  const metrics = Object.entries(fields).filter(([path]) => /^metrics\.\d+\.key$/.test(path)).map(([path, field]) => {
    const prefix = path.slice(0, -3)
    return { key: String(field.value || ''), label: String(value(fields, `${prefix}label`) || field.value || ''), metricValue: value(fields, `${prefix}value`), changePercent: value(fields, `${prefix}changePercent`), unit: value(fields, `${prefix}unit`) }
  }).filter(metric => metric.key)
  const sources = Object.entries(fields).filter(([path]) => /^sourceCollections\.\d+\.collection$/.test(path)).map(([, field]) => String(field.value || '')).filter(Boolean)

  return <section className="report-preview">
    <div className="report-preview__actions"><button type="button" onClick={() => window.print()}>Print report</button></div>
    <header><div className="assistant-eyebrow">AI ASSISTANT REPORT</div><h1>{title}</h1><p>{[reportType, status].join(' · ')}</p></header>
    <div className="report-preview__meta"><span><b>Period</b>{from ? new Date(String(from)).toLocaleDateString() : '—'} – {to ? new Date(String(to)).toLocaleDateString() : '—'}</span><span><b>Sources</b>{sources.join(', ') || '—'}</span><span><b>Generated</b>{generatedAt ? new Date(String(generatedAt)).toLocaleString() : '—'}</span></div>
    {metrics.length > 0 ? <div className="assistant-metrics">{metrics.map(metric => <div className="assistant-metric" key={metric.key}><span>{metric.label}</span><strong>{metric.metricValue == null ? '—' : `${Number(metric.metricValue).toLocaleString()}${metric.unit === 'percent' ? '%' : ''}`}</strong>{metric.changePercent != null ? <small>{Number(metric.changePercent) > 0 ? '↑' : Number(metric.changePercent) < 0 ? '↓' : '→'} {Math.abs(Number(metric.changePercent))}%</small> : null}</div>)}</div> : null}
    {summary ? <section><h2>Summary</h2><Markdown>{summary}</Markdown></section> : null}
    {markdown ? <section><h2>Report</h2><Markdown>{markdown}</Markdown></section> : null}
  </section>
}
