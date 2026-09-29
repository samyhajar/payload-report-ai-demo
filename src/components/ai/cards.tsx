'use client'
import { useState } from 'react'
import Link from 'next/link'
import type { KPIMetrics, compareMetrics, registrationStats } from '../../lib/analytics'
import type { Period } from '../../lib/dates'
import type { Proposal } from '../../ai/actions'
export type RecordItem = { id: number; title: string; subtitle?: string; email?: string; href: string }
export type CardData =
  | Proposal
  | { kind: 'kpi'; period: Period; comparisonPeriod?: Period; metrics: KPIMetrics; changes?: ReturnType<typeof compareMetrics> }
  | { kind: 'records'; total: number; records: RecordItem[] }
  | { kind: 'statistics'; period: Period; stats: ReturnType<typeof registrationStats> }
  | { kind: 'event'; event: { title: string }; stats: ReturnType<typeof registrationStats>; href: string }
  | { kind: 'created'; title: string; message: string; href: string }
  | { kind: 'cancelled'; message: string }
const labels: Record<keyof KPIMetrics,string> = {
  events: 'Events', registrations: 'Registrations', confirmedRegistrations: 'Confirmed',
  attendance: 'Attended', noShows: 'No-shows', cancellations: 'Cancellations',
  averageRegistrationsPerEvent: 'Registrations / event', attendanceRate: 'Attendance rate',
  averageAttendanceRate: 'Avg. attendance rate', capacityUtilization: 'Capacity utilization',
}
const rateKeys = new Set(['attendanceRate','averageAttendanceRate','capacityUtilization'])
export function KPIReportCard({ data }: { data: Extract<CardData,{kind:'kpi'}> }) {
  return <section className="copilot-card copilot-report">
    <div className="copilot-eyebrow">PERFORMANCE REPORT</div>
    <h3>{new Date(data.period.from).toLocaleDateString(undefined,{month:'long',year:'numeric'})} overview</h3>
    <p className="copilot-muted">{new Date(data.period.from).toLocaleDateString()} – {new Date(Date.parse(data.period.to)-1).toLocaleDateString()}</p>
    <div className="copilot-metrics">{(Object.keys(data.metrics) as (keyof KPIMetrics)[]).map(key => {
      const value = data.metrics[key], delta = data.changes?.[key], rate = rateKeys.has(key)
      return <div className="copilot-metric" key={key}><span>{labels[key]}</span><strong>{value === null ? '—' : value.toLocaleString()+(rate?'%':'')}</strong>
        {delta && <small>{delta.absolute === null ? 'No comparable data' : `${delta.absolute>0?'+':''}${delta.absolute}${rate?' pp':''}${!rate && delta.percentage !== null ? ` (${delta.percentage>0?'+':''}${delta.percentage}%)` : ''}`}</small>}
      </div>
    })}</div>
    {data.comparisonPeriod && <p className="copilot-muted">Changes vs. {new Date(data.comparisonPeriod.from).toLocaleDateString()} – {new Date(Date.parse(data.comparisonPeriod.to)-1).toLocaleDateString()}</p>}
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
  return <section className="copilot-card copilot-proposal">
    <div className="copilot-eyebrow">YOUR CONFIRMATION NEEDED</div><h3>{String(data.arguments.title)}</h3>
    <dl>{Object.entries(data.arguments).filter(([key])=>key!=='title').map(([key,value])=><div key={key}><dt>{key.replace(/([A-Z])/g,' $1')}</dt><dd>{/Date$/.test(key) ? new Date(String(value)).toLocaleString(undefined,{dateStyle:'medium',timeStyle:'short'}) : String(value)}</dd></div>)}</dl>
    <p className="copilot-muted">Review before saving · expires {new Date(data.expiresAt).toLocaleTimeString(undefined,{hour:'2-digit',minute:'2-digit'})}</p>
    {error && <p role="alert" className="copilot-error">{error}</p>}
    {resolved ? <p>Proposal resolved.</p> : <div className="copilot-actions"><button disabled={busy} onClick={()=>decide('cancel')}>Cancel</button><button className="copilot-primary" disabled={busy} onClick={()=>decide('confirm')}>{busy ? 'Saving…' : data.tool==='create_event'?'Create event':'Create task'}</button></div>}
  </section>
}
export function RichCard({ data, onResult }: { data: CardData; onResult: (data: CardData) => void }) {
  if (data.kind==='proposal') return <ConfirmationCard data={data} onResult={onResult}/>
  if (data.kind==='kpi') return <KPIReportCard data={data}/>
  if (data.kind==='records') return <section className="copilot-card"><div className="copilot-eyebrow">{data.total} MATCH{data.total===1?'':'ES'}</div>{data.records.length ? data.records.map(r=><Link className="copilot-record" href={r.href} key={r.id}><strong>{r.title}<span>↗</span></strong><span>{r.subtitle}</span>{r.email && <span>{r.email}</span>}</Link>) : <p>No matching records found.</p>}{data.total>data.records.length && <p className="copilot-muted">Showing the first {data.records.length}. Narrow your search for more specific results.</p>}</section>
  if (data.kind==='statistics'||data.kind==='event') return <section className="copilot-card"><div className="copilot-eyebrow">REGISTRATION INSIGHTS</div>{data.kind==='event'&&<Link href={data.href}><h3>{data.event.title}</h3></Link>}<strong className="copilot-stat">{data.stats.totalRegistrations}</strong><p>Total registrations</p><div className="copilot-stat-list">{Object.entries(data.stats).filter(([key])=>key!=='totalRegistrations').map(([key,value])=><div key={key}><span>{key.replace(/([A-Z])/g,' $1')}</span><strong>{value===null?'—':value}{key==='attendanceRate'&&value!==null?'%':''}</strong></div>)}</div></section>
  if (data.kind==='created') return <section className="copilot-card copilot-success"><strong>✓ {data.message}</strong><Link className="copilot-record" href={data.href}>{data.title} ↗</Link></section>
  return <section className="copilot-card">{data.message}</section>
}
