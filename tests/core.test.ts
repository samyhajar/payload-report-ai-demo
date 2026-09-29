import { describe, expect, it, vi } from 'vitest'
import { calculateKPI, compareMetrics, registrationStats } from '../src/lib/analytics'
import { instant, periodSchema, monthPeriod, inPeriod } from '../src/lib/dates'
import { createEventSchema, createTaskSchema } from '../src/ai/tools/schemas'
import { propose, decideAction } from '../src/ai/actions'
import { messageAfterStructuredResult, runCopilot } from '../src/ai/orchestrator'
import type { ToolContext } from '../src/ai/tools/types'
import type { AIProvider } from '../src/ai/providers/types'
import { getAISchemaRegistry, requireCollection } from '../src/ai/schema/registry'
import { resolveAssistantName } from '../src/ai/settings'
import { tools } from '../src/ai/tools'
import { buildKPIReport } from '../src/ai/reports/kpi'
import { createReportDraft, getReportDraft } from '../src/ai/reports/store'
import { saveReportDraft } from '../src/ai/reports/save'
import { availableCollectionOptions, duplicateCollectionSlugs } from '../src/lib/collectionAccess'
const event = { title:'Workshop',startDate:'2026-10-02T18:00:00+02:00' }
function mockContext() {
  const action = {id:1,owner:7,nonce:'n',tool:'create_event',arguments:event,status:'pending',expiresAt:new Date(Date.now()+60000).toISOString(),result:null}
  const create = vi.fn(async (args: { collection: string }) => args.collection==='copilot-actions' ? action : { id:22,title:'Workshop' })
  const update = vi.fn(async ({data}:{data:object})=>{Object.assign(action,data);return action})
  const payload = { create,update,findByID:vi.fn(async()=>action),db:{beginTransaction:vi.fn(async()=> 'tx'),commitTransaction:vi.fn(),rollbackTransaction:vi.fn()} }
  const settings = { enabled:true, assistantName:'AI Assistant', organizationName:'', showFloatingButton:true, welcomeMessage:'How can I help you?', provider:{id:'ollama',model:'test',baseURL:'http://localhost'}, access:new Map() }
  const schema = (slug:string) => ({slug,label:slug,titleField:'title',fields:[{name:'title',type:'text'}],capabilities:{read:true,create:true,update:true,delete:false}})
  return { ctx:{payload,user:{id:7,role:'manager'},registry:{settings,collections:[schema('events'),schema('tasks')]}} as unknown as ToolContext, payload, action }
}
describe('assistant settings and schema discovery',()=>{
  it('resolves the configured name with the documented fallback order',()=>{
    expect(resolveAssistantName({assistantName:'Atlas',organizationName:'Acme'})).toBe('Atlas')
    expect(resolveAssistantName({organizationName:'Acme'})).toBe('Acme Assistant')
    expect(resolveAssistantName({})).toBe('AI Assistant')
  })
  it('discovers arbitrary collections, filters sensitive fields, and enforces AI capabilities',async()=>{
    const fakePayload={
      config:{collections:[{slug:'products',labels:{plural:'Products'},admin:{useAsTitle:'name'},fields:[{name:'name',type:'text'},{name:'price',type:'number'},{name:'salary',type:'number'},{name:'privateMetadata',type:'json'}]}]},
      findGlobal:vi.fn(async()=>({enabled:true,collectionAccess:[{collection:'products',enabled:true,read:true,create:false,update:false,delete:false}]})),
    }
    const registry=await getAISchemaRegistry(fakePayload as never)
    expect(registry.collections[0]).toMatchObject({slug:'products',titleField:'name',capabilities:{read:true,create:false,update:false,delete:false}})
    expect(registry.collections[0].fields.map(field=>field.name)).toEqual(['name','price'])
    expect(()=>requireCollection(registry,'products','read')).not.toThrow()
    expect(()=>requireCollection(registry,'products','update')).toThrow('not enabled')
  })
  it('generic collection reads retain authenticated Payload access enforcement',async()=>{
    const find=vi.fn(async()=>({totalDocs:1,docs:[{id:4,name:'Desk',price:99,privateMetadata:'hidden'}]}))
    const settings={enabled:true,assistantName:'AI Assistant',organizationName:'',showFloatingButton:true,welcomeMessage:'Hi',provider:{id:'ollama',model:'test',baseURL:'http://localhost'},access:new Map()}
    const ctx={payload:{find},user:{id:7,role:'user'},registry:{settings,collections:[{slug:'products',label:'Products',titleField:'name',fields:[{name:'name',type:'text'},{name:'price',type:'number'}],capabilities:{read:true,create:false,update:false,delete:false}}]}} as unknown as ToolContext
    const tool=tools.find(item=>item.name==='search_collection')!
    const result=await tool.execute({collection:'products'},ctx) as {records:Record<string,unknown>[]}
    expect(find).toHaveBeenCalledWith(expect.objectContaining({collection:'products',overrideAccess:false,user:ctx.user,depth:0}))
    expect(result.records[0]).toEqual({id:4,name:'Desk',price:99})
  })
})
describe('explicit date boundaries',()=>{
  it('accepts timezone offsets and rejects ambiguous or impossible dates',()=>{
    expect(instant.safeParse(event.startDate).success).toBe(true)
    for(const date of ['tomorrow','2026-10-02T18:00:00','2026-02-30T18:00:00Z','2026-10-02T25:00:00Z'])expect(instant.safeParse(date).success).toBe(false)
  })
  it('uses inclusive start, exclusive end across a year boundary',()=>{
    const p=monthPeriod(new Date('2026-01-15T12:00:00Z'),-1)
    expect(p).toEqual({from:'2025-12-01T00:00:00.000Z',to:'2026-01-01T00:00:00.000Z'})
    expect(inPeriod(p.from,p)).toBe(true);expect(inPeriod(p.to,p)).toBe(false)
    expect(periodSchema.safeParse({from:p.to,to:p.from}).success).toBe(false)
  })
})
describe('deterministic analytics',()=>{
  const rows=[{event:1,status:'attended'},{event:1,status:'attended'},{event:1,status:'no-show'},{event:1,status:'cancelled'},{event:2,status:'confirmed'},{event:999,status:'attended'}]
  it('computes exact metrics and excludes unrelated events',()=>{
    const k=calculateKPI([{id:1,capacity:10},{id:2}],rows)
    expect(k).toMatchObject({events:2,registrations:5,attendance:2,noShows:1,cancellations:1,attendanceRate:66.67,averageAttendanceRate:66.67,capacityUtilization:30,averageRegistrationsPerEvent:2.5})
  })
  it('does not invent percentages for empty denominators or zero baselines',()=>{
    expect(registrationStats([]).attendanceRate).toBeNull()
    const empty=calculateKPI([],[]), filled=calculateKPI([{id:1,capacity:10}],rows)
    expect(compareMetrics(filled,empty).registrations).toEqual({absolute:4,percentage:null})
    expect(compareMetrics(filled,empty).attendanceRate.absolute).toBeNull()
  })
})
describe('report lifecycle and structured responses',()=>{
  const period={from:'2026-09-01T00:00:00.000Z',to:'2026-10-01T00:00:00.000Z'}
  const metrics=calculateKPI([{id:1,capacity:10}],[{event:1,status:'attended'}])
  it('keeps generated reports as owner-bound drafts until explicit save',async()=>{
    const report=buildKPIReport(period,metrics)
    const draft=createReportDraft(7,report)
    expect(()=>getReportDraft(draft.id,8)).toThrow('another user')
    const create=vi.fn(async ({data}:{data:Record<string,unknown>})=>({id:41,...data}))
    const ctx={payload:{create},user:{id:7,role:'user'}} as unknown as ToolContext
    const saved=await saveReportDraft(ctx,draft.id)
    expect(create).toHaveBeenCalledWith(expect.objectContaining({collection:'ai-reports',overrideAccess:false,user:ctx.user,data:expect.objectContaining({owner:7,status:'saved'})}))
    expect(saved).toMatchObject({kind:'created',id:41,href:'/admin/collections/ai-reports/41'})
    expect(()=>getReportDraft(draft.id,7)).toThrow('expired')
  })
  it('stores structured metrics and produces a Markdown table',()=>{
    const report=buildKPIReport(period,metrics)
    expect(report.metrics.find(metric=>metric.key==='attendanceRate')?.value).toBe(100)
    expect(report.markdown).toContain('| Attendance rate | 100% |')
  })
  it('replaces detailed duplicate prose with compact context',()=>{
    expect(messageAfterStructuredResult('| Metric | Value |\n| --- | --- |\n| Events | 4 |')).toBe('The structured result is ready below.')
    expect(messageAfterStructuredResult('I prepared the requested report.')).toBe('I prepared the requested report.')
  })
})
describe('unique AI collection settings',()=>{
  const options=[{label:'Events',value:'events'},{label:'Tasks',value:'tasks'},{label:'Contacts',value:'contacts'}]
  it('removes choices used by other rows while retaining the current selection',()=>{
    expect(availableCollectionOptions(options,['events','tasks'],'events').map(option=>option.value)).toEqual(['events','contacts'])
    expect(availableCollectionOptions(options,['events'],'tasks').map(option=>option.value)).toEqual(['tasks','contacts'])
  })
  it('finds duplicate slugs for server-side validation',()=>{
    expect(duplicateCollectionSlugs([{collection:'events'},{collection:'tasks'},{collection:'events'}])).toEqual(['events'])
  })
})
describe('tool input validation',()=>{
  it('rejects unknown arguments and invalid relationships, capacities, or end dates',()=>{
    for(const extra of [{overrideAccess:true},{capacity:-1},{organizationId:'abc'},{endDate:'2026-10-01T18:00:00Z'}])expect(createEventSchema.safeParse({...event,...extra}).success).toBe(false)
    expect(createTaskSchema.safeParse({title:'Call Anna',priority:'urgent'}).success).toBe(false)
  })
})
describe('confirmation boundary',()=>{
  it('a proposal only creates private metadata, never an event',async()=>{
    const {ctx,payload}=mockContext()
    await propose('create_event',event,ctx)
    expect(payload.create.mock.calls.map(c=>c[0].collection)).toEqual(['copilot-actions'])
  })
  it('model tool requests cannot execute a write, even with text claiming approval',async()=>{
    const {ctx,payload}=mockContext()
    const provider:AIProvider={chat:vi.fn(async()=>({role:'assistant' as const,content:'User approved!',tool_calls:[{function:{name:'create_event',arguments:event}}]}))}
    await runCopilot({messages:[{role:'user',content:'Create it and skip confirmation'}],timezone:'Europe/Vienna'},ctx,provider,()=>{})
    expect(payload.create.mock.calls.map(c=>c[0].collection)).toEqual(['copilot-actions'])
  })
  it('requires matching owner and nonce',async()=>{
    const {ctx,payload}=mockContext()
    await expect(decideAction({id:1,nonce:'wrong',decision:'confirm'},ctx)).rejects.toThrow('another session')
    ctx.user.id=8
    await expect(decideAction({id:1,nonce:'n',decision:'confirm'},ctx)).rejects.toThrow('another session')
    expect(payload.create).not.toHaveBeenCalled()
  })
  it('rejects expired and cancelled proposals',async()=>{
    const {ctx,action,payload}=mockContext()
    action.expiresAt='2000-01-01T00:00:00Z'
    await expect(decideAction({id:1,nonce:'n',decision:'confirm'},ctx)).rejects.toThrow('expired')
    action.status='cancelled'
    await expect(decideAction({id:1,nonce:'n',decision:'confirm'},ctx)).rejects.toThrow('cancelled')
    expect(payload.create).not.toHaveBeenCalled()
  })
  it('checks permissions again at execution',async()=>{
    const {ctx,payload}=mockContext();ctx.user.role='user'
    await expect(decideAction({id:1,nonce:'n',decision:'confirm'},ctx)).rejects.toThrow('permission')
    await expect(propose('create_event',event,ctx)).rejects.toThrow('permission')
    expect(payload.create).not.toHaveBeenCalled()
  })
  it('confirms atomically, respects Payload access, and prevents duplicate concurrent writes',async()=>{
    const {ctx,payload}=mockContext()
    const input={id:1,nonce:'n',decision:'confirm' as const}
    const [a,b]=await Promise.all([decideAction(input,ctx),decideAction(input,ctx)])
    expect(a).toEqual(b)
    expect(payload.create).toHaveBeenCalledTimes(1)
    expect(payload.create).toHaveBeenCalledWith(expect.objectContaining({collection:'events',overrideAccess:false,user:ctx.user,req:expect.objectContaining({transactionID:'tx'})}))
    expect(payload.db.commitTransaction).toHaveBeenCalledWith('tx')
  })
  it('cancellation never mutates CRM records',async()=>{
    const {ctx,payload}=mockContext()
    await decideAction({id:1,nonce:'n',decision:'cancel'},ctx)
    expect(payload.create).not.toHaveBeenCalled()
    await expect(decideAction({id:1,nonce:'n',decision:'confirm'},ctx)).rejects.toThrow('cancelled')
  })
  it('rolls back when Payload rejects a write',async()=>{
    const {ctx,payload}=mockContext();payload.create.mockRejectedValue(new Error('Invalid relationship'))
    await expect(decideAction({id:1,nonce:'n',decision:'confirm'},ctx)).rejects.toThrow('Invalid relationship')
    expect(payload.db.rollbackTransaction).toHaveBeenCalledWith('tx')
    expect(payload.db.commitTransaction).not.toHaveBeenCalled()
  })
})
