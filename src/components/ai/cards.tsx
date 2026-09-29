'use client'
import { useState } from 'react'
import Link from 'next/link'
import type { KPIMetrics, compareMetrics, registrationStats } from '../../lib/analytics'
import type { Period } from '../../lib/dates'
import type { Proposal } from '../../ai/actions'
import type { AICollectionSchema } from '../../ai/schema/registry'
export type RecordItem = { id: number; title: string; subtitle?: string; email?: string; href: string }
export type CardData =
  | Proposal
  | { kind: 'kpi'; period: Period; comparisonPeriod?: Period; metrics: KPIMetrics; changes?: ReturnType<typeof compareMetrics> }
  | { kind: 'records'; total: number; records: RecordItem[] }
  | { kind: 'statistics'; period: Period; stats: ReturnType<typeof registrationStats> }
  | { kind: 'event'; event: { title: string }; stats: ReturnType<typeof registrationStats>; href: string }
  | { kind: 'created'; title: string; message: string; href: string }
  | { kind: 'cancelled'; message: string }
  | { kind: 'collections'; collections: AICollectionSchema[] }
  | { kind: 'collectionRecords'; collection: string; label: string; total: number; records: Record<string, unknown>[] }
  | { kind: 'record'; collection: string; label: string; record: Record<string, unknown> }
const labels: Record<keyof KPIMetrics,string> = {
  events: 'Events', registrations: 'Registrations', confirmedRegistrations: 'Confirmed',
  attendance: 'Attended', noShows: 'No-shows', cancellations: 'Cancellations',
  averageRegistrationsPerEvent: 'Registrations / event', attendanceRate: 'Attendance rate',
  averageAttendanceRate: 'Avg. attendance rate', capacityUtilization: 'Capacity utilization',
}
const rateKeys = new Set(['attendanceRate','averageAttendanceRate','capacityUtilization'])
export function KPIReportCard({ data }: { data: Extract<CardData,{kind:'kpi'}> }) {
  return <section className="assistant-card assistant-report">
    <div className="assistant-eyebrow">PERFORMANCE REPORT</div>
    <h3>{new Date(data.period.from).toLocaleDateString(undefined,{month:'long',year:'numeric'})} overview</h3>
    <p className="assistant-muted">{new Date(data.period.from).toLocaleDateString()} – {new Date(Date.parse(data.period.to)-1).toLocaleDateString()}</p>
    <div className="assistant-metrics">{(Object.keys(data.metrics) as (keyof KPIMetrics)[]).map(key => {
      const value = data.metrics[key], delta = data.changes?.[key], rate = rateKeys.has(key)
      return <div className="assistant-metric" key={key}><span>{labels[key]}</span><strong>{value === null ? '—' : value.toLocaleString()+(rate?'%':'')}</strong>
        {delta && <small>{delta.absolute === null ? 'No comparable data' : `${delta.absolute>0?'+':''}${delta.absolute}${rate?' pp':''}${!rate && delta.percentage !== null ? ` (${delta.percentage>0?'+':''}${delta.percentage}%)` : ''}`}</small>}
      </div>
    })}</div>
    {data.comparisonPeriod && <p className="assistant-muted">Changes vs. {new Date(data.comparisonPeriod.from).toLocaleDateString()} – {new Date(Date.parse(data.comparisonPeriod.to)-1).toLocaleDateString()}</p>}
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
export function RichCard({ data, onResult }: { data: CardData; onResult: (data: CardData) => void }) {
  if (data.kind==='proposal') return <ConfirmationCard data={data} onResult={onResult}/>
  if (data.kind==='kpi') return <KPIReportCard data={data}/>
  if (data.kind==='records') return <section className="assistant-card"><div className="assistant-eyebrow">{data.total} MATCH{data.total===1?'':'ES'}</div>{data.records.length ? data.records.map(r=><Link className="assistant-record" href={r.href} key={r.id}><strong>{r.title}<span>↗</span></strong><span>{r.subtitle}</span>{r.email && <span>{r.email}</span>}</Link>) : <p>No matching records found.</p>}{data.total>data.records.length && <p className="assistant-muted">Showing the first {data.records.length}. Narrow your search for more specific results.</p>}</section>
  if (data.kind === 'collections') return <section className="assistant-card"><div className="assistant-eyebrow">AVAILABLE PAYLOAD DATA</div>{data.collections.map(collection => <div className="assistant-record" key={collection.slug}><strong>{collection.label}</strong><span>{Object.entries(collection.capabilities).filter(([, allowed]) => allowed).map(([operation]) => operation).join(' · ')}</span><span>{collection.fields.map(field => field.name).join(', ') || 'No fields exposed'}</span></div>)}</section>
  if (data.kind === 'collectionRecords') return <section className="assistant-card"><div className="assistant-eyebrow">{data.total} {data.label.toUpperCase()}</div>{data.records.length ? data.records.map(record => { const id = String(record.id); const title = String(record.name || record.title || Object.values(record).find(value => typeof value === 'string') || `#${id}`); return <Link className="assistant-record" href={`/admin/collections/${data.collection}/${id}`} key={id}><strong>{title}<span>↗</span></strong><span>{Object.entries(record).filter(([key]) => !['id','name','title'].includes(key)).slice(0, 3).map(([key, value]) => `${key}: ${String(value)}`).join(' · ')}</span></Link> }) : <p>No records found.</p>}</section>
  if (data.kind === 'record') return <section className="assistant-card"><div className="assistant-eyebrow">{data.label.toUpperCase()} RECORD</div><dl>{Object.entries(data.record).map(([key, value]) => <div key={key}><dt>{key.replace(/([A-Z])/g, ' $1')}</dt><dd>{typeof value === 'object' ? JSON.stringify(value) : String(value ?? '—')}</dd></div>)}</dl></section>
  if (data.kind==='statistics'||data.kind==='event') return <section className="assistant-card"><div className="assistant-eyebrow">REGISTRATION INSIGHTS</div>{data.kind==='event'&&<Link href={data.href}><h3>{data.event.title}</h3></Link>}<strong className="assistant-stat">{data.stats.totalRegistrations}</strong><p>Total registrations</p><div className="assistant-stat-list">{Object.entries(data.stats).filter(([key])=>key!=='totalRegistrations').map(([key,value])=><div key={key}><span>{key.replace(/([A-Z])/g,' $1')}</span><strong>{value===null?'—':value}{key==='attendanceRate'&&value!==null?'%':''}</strong></div>)}</div></section>
  if (data.kind==='created') return <section className="assistant-card assistant-success"><strong>✓ {data.message}</strong><Link className="assistant-record" href={data.href}>{data.title} ↗</Link></section>
  return <section className="assistant-card">{data.message}</section>
}
