'use client'
import { useState } from 'react'
import Link from 'next/link'
import type { registrationStats } from '../../lib/analytics'
import type { Period } from '../../lib/dates'
import type { Proposal } from '../../ai/actions'
import type { AICollectionSchema } from '../../ai/schema/registry'
import type { StructuredReport } from '../../ai/reports/types'
import { Markdown } from '../Markdown'
export type RecordItem = { id: number; title: string; subtitle?: string; email?: string; href: string }
export type CardData =
  | Proposal
  | { kind: 'kpi'; draftId: string; report: StructuredReport; period: Period; comparisonPeriod?: Period; metrics: Record<string, number | null>; changes?: Record<string, { absolute: number | null; percentage: number | null }> }
  | { kind: 'reports'; total: number; reports: { id: number; title: string; status: string; reportType: string; updatedAt: string; href: string }[] }
  | { kind: 'savedReport'; report: StructuredReport & { id: number }; href: string }
  | { kind: 'records'; total: number; records: RecordItem[] }
  | { kind: 'statistics'; period: Period; stats: ReturnType<typeof registrationStats> }
  | { kind: 'event'; event: { title: string }; stats: ReturnType<typeof registrationStats>; href: string }
  | { kind: 'created'; title: string; message: string; href: string }
  | { kind: 'cancelled'; message: string }
  | { kind: 'collections'; collections: AICollectionSchema[] }
  | { kind: 'collectionRecords'; collection: string; label: string; total: number; records: Record<string, unknown>[] }
  | { kind: 'record'; collection: string; label: string; record: Record<string, unknown> }
export function KPIReportCard({ data, onResult, onModify }: { data: Extract<CardData,{kind:'kpi'}>; onResult: (data: CardData) => void; onModify: (draftId: string) => void }) {
  const [busy, setBusy] = useState(false), [error, setError] = useState('')
  async function save() {
    setBusy(true); setError('')
    try {
      const response = await fetch('/api/ai/reports', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ draftId: data.draftId }) })
      const result = await response.json()
      if (!response.ok) throw new Error(result.error || 'Could not save this report.')
      onResult(result)
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Could not save this report.') }
    finally { setBusy(false) }
  }
  return <section className="assistant-card assistant-report">
    <div className="assistant-eyebrow">REPORT DRAFT</div>
    <h3>{data.report.title}</h3>
    <p className="assistant-muted">{new Date(data.period.from).toLocaleDateString()} – {new Date(Date.parse(data.period.to)-1).toLocaleDateString()}</p>
    <div className="assistant-metrics">{data.report.metrics.map(metric => <div className="assistant-metric" key={metric.key}><span>{metric.label}</span><strong>{metric.value === null ? '—' : `${metric.value.toLocaleString()}${metric.unit === 'percent' ? '%' : ''}`}</strong>{metric.changeValue != null && <small>{metric.changeValue > 0 ? '+' : ''}{metric.changeValue}{metric.unit === 'percent' ? ' pp' : ''}</small>}</div>)}</div>
    {data.comparisonPeriod && <p className="assistant-muted">Changes vs. {new Date(data.comparisonPeriod.from).toLocaleDateString()} – {new Date(Date.parse(data.comparisonPeriod.to)-1).toLocaleDateString()}</p>}
    {data.report.sections.map(section => <section className="assistant-report-section" key={section.heading}><h4>{section.heading}</h4>{section.markdown && <Markdown>{section.markdown}</Markdown>}</section>)}
    {error && <p role="alert" className="assistant-error">{error}</p>}
    <div className="assistant-actions"><button disabled={busy} onClick={() => onModify(data.draftId)}>Modify report</button><button className="assistant-primary" disabled={busy} onClick={save}>{busy ? 'Saving…' : 'Save report'}</button></div>
    <details><summary>How these metrics work</summary><p>Events starting in this period and their registrations. Attendance: attended ÷ (attended + no-shows). Capacity: non-cancelled registrations for events with capacity ÷ their total capacity. A dash means no denominator. Rate changes are percentage points.</p></details>
  </section>
}
function ConfirmationCard({ data, onResult }: { data: Proposal; onResult: (data: CardData) => void }) {
  const [busy,setBusy] = useState(false), [resolved,setResolved] = useState(false), [error,setError] = useState('')
  async function decide(decision: 'confirm'|'cancel') {
    setBusy(true); setError('')
    try {
      const response = await fetch('/api/ai/actions',{method:'POST', headers:{'Content-Type':'application/json'},body:JSON.stringify({id:data.id,nonce:data.nonce,decision})})
      const result = await response.json()
      if (!response.ok) throw new Error(result.error || 'Could not complete this action.')
      setResolved(true); onResult(result)
    } catch (e) { setError(e instanceof Error ? e.message : 'Connection lost. Please try again.') }
    finally { setBusy(false) }
  }
  const proposalTitle = String(data.arguments.title || (data.arguments.data as Record<string, unknown> | undefined)?.title || (data.arguments.data as Record<string, unknown> | undefined)?.name || `${data.tool.replace('_', ' ')} · ${data.arguments.collection || ''}`)
  return <section className="assistant-card assistant-proposal">
    <div className="assistant-eyebrow">YOUR CONFIRMATION NEEDED</div><h3>{proposalTitle}</h3>
    <dl>{Object.entries(data.arguments).filter(([key])=>key!=='title').map(([key,value])=><div key={key}><dt>{key.replace(/([A-Z])/g,' $1')}</dt><dd>{/Date$/.test(key) ? new Date(String(value)).toLocaleString(undefined,{dateStyle:'medium',timeStyle:'short'}) : String(value)}</dd></div>)}</dl>
    <p className="assistant-muted">Review before saving · expires {new Date(data.expiresAt).toLocaleTimeString(undefined,{hour:'2-digit',minute:'2-digit'})}</p>
    {error && <p role="alert" className="assistant-error">{error}</p>}
    {resolved ? <p>Proposal resolved.</p> : <div className="assistant-actions"><button disabled={busy} onClick={()=>decide('cancel')}>Cancel</button><button className="assistant-primary" disabled={busy} onClick={()=>decide('confirm')}>{busy ? 'Saving…' : data.tool === 'create_event' ? 'Create event' : data.tool === 'create_task' ? 'Create task' : data.tool === 'create_record' ? 'Create record' : 'Update record'}</button></div>}
  </section>
}
export function RichCard({ data, onResult, onModify }: { data: CardData; onResult: (data: CardData) => void; onModify: (draftId: string) => void }) {
  if (data.kind==='proposal') return <ConfirmationCard data={data} onResult={onResult}/>
  if (data.kind==='kpi') return <KPIReportCard data={data} onResult={onResult} onModify={onModify}/>
  if (data.kind==='reports') return <section className="assistant-card"><div className="assistant-eyebrow">{data.total} SAVED REPORT{data.total===1?'':'S'}</div>{data.reports.map(report=><Link className="assistant-record" href={report.href} key={report.id}><strong>{report.title}<span>↗</span></strong><span>{report.reportType} · {report.status} · {new Date(report.updatedAt).toLocaleDateString()}</span></Link>)}</section>
  if (data.kind==='savedReport') return <section className="assistant-card assistant-report"><div className="assistant-eyebrow">SAVED REPORT</div><Link href={data.href}><h3>{data.report.title} ↗</h3></Link>{data.report.summary&&<Markdown>{data.report.summary}</Markdown>}<div className="assistant-metrics">{data.report.metrics?.map(metric=><div className="assistant-metric" key={metric.key}><span>{metric.label}</span><strong>{metric.value==null?'—':`${metric.value}${metric.unit==='percent'?'%':''}`}</strong></div>)}</div></section>
  if (data.kind==='records') return <section className="assistant-card"><div className="assistant-eyebrow">{data.total} MATCH{data.total===1?'':'ES'}</div>{data.records.length ? data.records.map(r=><Link className="assistant-record" href={r.href} key={r.id}><strong>{r.title}<span>↗</span></strong><span>{r.subtitle}</span>{r.email && <span>{r.email}</span>}</Link>) : <p>No matching records found.</p>}{data.total>data.records.length && <p className="assistant-muted">Showing the first {data.records.length}. Narrow your search for more specific results.</p>}</section>
  if (data.kind === 'collections') return <section className="assistant-card"><div className="assistant-eyebrow">AVAILABLE PAYLOAD DATA</div>{data.collections.map(collection => <div className="assistant-record" key={collection.slug}><strong>{collection.label}</strong><span>{Object.entries(collection.capabilities).filter(([, allowed]) => allowed).map(([operation]) => operation).join(' · ')}</span><span>{collection.fields.map(field => field.name).join(', ') || 'No fields exposed'}</span></div>)}</section>
  if (data.kind === 'collectionRecords') return <section className="assistant-card"><div className="assistant-eyebrow">{data.total} {data.label.toUpperCase()}</div>{data.records.length ? data.records.map(record => { const id = String(record.id); const title = String(record.name || record.title || Object.values(record).find(value => typeof value === 'string') || `#${id}`); return <Link className="assistant-record" href={`/admin/collections/${data.collection}/${id}`} key={id}><strong>{title}<span>↗</span></strong><span>{Object.entries(record).filter(([key]) => !['id','name','title'].includes(key)).slice(0, 3).map(([key, value]) => `${key}: ${String(value)}`).join(' · ')}</span></Link> }) : <p>No records found.</p>}</section>
  if (data.kind === 'record') return <section className="assistant-card"><div className="assistant-eyebrow">{data.label.toUpperCase()} RECORD</div><dl>{Object.entries(data.record).map(([key, value]) => <div key={key}><dt>{key.replace(/([A-Z])/g, ' $1')}</dt><dd>{typeof value === 'object' ? JSON.stringify(value) : String(value ?? '—')}</dd></div>)}</dl></section>
  if (data.kind==='statistics'||data.kind==='event') return <section className="assistant-card"><div className="assistant-eyebrow">REGISTRATION INSIGHTS</div>{data.kind==='event'&&<Link href={data.href}><h3>{data.event.title}</h3></Link>}<strong className="assistant-stat">{data.stats.totalRegistrations}</strong><p>Total registrations</p><div className="assistant-stat-list">{Object.entries(data.stats).filter(([key])=>key!=='totalRegistrations').map(([key,value])=><div key={key}><span>{key.replace(/([A-Z])/g,' $1')}</span><strong>{value===null?'—':value}{key==='attendanceRate'&&value!==null?'%':''}</strong></div>)}</div></section>
  if (data.kind==='created') return <section className="assistant-card assistant-success"><strong>✓ {data.message}</strong><Link className="assistant-record" href={data.href}>{data.title} ↗</Link></section>
  return <section className="assistant-card">{data.message}</section>
}
