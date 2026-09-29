import 'dotenv/config'
import assert from 'node:assert/strict'
import { getPayload } from 'payload'
import config from '../payload.config'
import { tools } from '../src/ai/tools'
import { decideAction, type Proposal } from '../src/ai/actions'
import { monthPeriod } from '../src/lib/dates'
import { runCopilot, type ChatEvent } from '../src/ai/orchestrator'
import { OllamaProvider } from '../src/ai/providers/ollama'
import { saveReportDraft } from '../src/ai/reports/save'
const payload=await getPayload({config})
const created:{collection:'events'|'tasks'|'products'|'users'|'ai-reports';id:number}[]=[]
try {
 const user=(await payload.find({collection:'users',where:{email:{equals:process.env.SEED_ADMIN_EMAIL}},limit:1})).docs[0]
 assert(user,'Seed admin missing')
 const staleBrowserUsers=await payload.find({collection:'users',where:{email:{like:'assistant-user-'}},limit:100,overrideAccess:true})
 for(const stale of staleBrowserUsers.docs) await payload.delete({collection:'users',id:stale.id,overrideAccess:true})
 if(staleBrowserUsers.totalDocs) console.info(`CLEANED ${staleBrowserUsers.totalDocs} orphaned browser-test user(s)`)
 const ctx={payload,user}
 const run=async(name:string,args:unknown)=>{const tool=tools.find(t=>t.name===name);assert(tool);return await tool.execute(args,ctx) as Record<string,unknown>}
 const product=await payload.create({collection:'products',data:{name:'Generic discovery verification',description:'Created by the integration test.',price:12,status:'active'}})
 created.push({collection:'products',id:product.id})
 const collections=await run('list_collections',{}) as {collections:{slug:string}[]}
 assert(collections.collections.some(collection=>collection.slug==='products'),'Products missing from schema registry')
 const products=await run('search_collection',{collection:'products',query:'Generic discovery verification'}) as {total:number;records:Record<string,unknown>[]}
 assert(products.total>=1&&products.records.some(record=>record.name==='Generic discovery verification'),'Generic Products query failed')
 console.info('PASS generic collection discovery and Products query')
 const deniedUser=await payload.create({collection:'users',overrideAccess:true,data:{email:`settings-denied-${Date.now()}@example.test`,password:'integration-password-123',name:'Settings denied user',role:'user'}})
 created.push({collection:'users',id:deniedUser.id})
 await assert.rejects(payload.findGlobal({slug:'ai-assistant',user:deniedUser,overrideAccess:false}))
 console.info('PASS non-admin AI settings access denied')
 const search=await run('search_contacts',{query:'Anna Müller'})
 assert(Number(search.total)>=1);console.info('PASS CRM contact search')
 const orgs=await run('search_contacts',{organization:'Acme'});assert(Number(orgs.total)>0);console.info('PASS organization relationship search')
 const noContacts=await run('search_organizations',{withoutContacts:true});assert(Number(noContacts.total)>=2);console.info('PASS organizations without contacts')
 const event=(await payload.find({collection:'events',limit:1})).docs[0]
 const contextual=await run('get_event',{eventId:String(event.id)});assert(contextual.stats);console.info('PASS current event statistics')
 const period=monthPeriod()
 const stats=await run('registration_statistics',period)
 const expected=await payload.count({collection:'registrations',where:{and:[{registrationDate:{greater_than_equal:period.from}},{registrationDate:{less_than:period.to}}]}})
 assert.equal((stats.stats as {totalRegistrations:number}).totalRegistrations,expected.totalDocs);console.info('PASS exact registration statistics')
 const reportsBefore=(await payload.count({collection:'ai-reports'})).totalDocs
 const report=await run('generate_kpi_report',{period,comparisonPeriod:monthPeriod(new Date(),-1)}) as {draftId:string;metrics:unknown;changes:unknown}
 assert(report.metrics&&report.changes)
 assert.equal((await payload.count({collection:'ai-reports'})).totalDocs,reportsBefore,'Generating a report must not persist it')
 const savedReport=await saveReportDraft(ctx,report.draftId)
 created.push({collection:'ai-reports',id:savedReport.id})
 assert.equal((await payload.count({collection:'ai-reports'})).totalDocs,reportsBefore+1)
 const reopened=await payload.findByID({collection:'ai-reports',id:savedReport.id})
 assert(reopened.metrics?.length&&reopened.structuredData,'Saved structured report did not reopen with its data')
 const invisible=await payload.find({collection:'ai-reports',user:deniedUser,overrideAccess:false,where:{id:{equals:savedReport.id}}})
 assert.equal(invisible.totalDocs,0,'A normal user could read another user report')
 const ownReport=await payload.create({collection:'ai-reports',user:deniedUser,overrideAccess:false,data:{title:'User-owned access report',status:'saved',reportType:'verification',owner:user.id,sourceCollections:[],metrics:[],sections:[],summary:'Private report',markdown:'## Private',generatedAt:new Date().toISOString()}})
 created.push({collection:'ai-reports',id:ownReport.id})
 assert.equal(typeof ownReport.owner==='number'?ownReport.owner:ownReport.owner.id,deniedUser.id,'Owner hook did not enforce the authenticated user')
 const ownVisible=await payload.find({collection:'ai-reports',user:deniedUser,overrideAccess:false})
 assert.deepEqual(ownVisible.docs.map(item=>item.id),[ownReport.id])
 const adminVisible=await payload.find({collection:'ai-reports',user,overrideAccess:false,where:{id:{in:[savedReport.id,ownReport.id]}}})
 assert.equal(adminVisible.totalDocs,2)
 console.info('PASS KPI draft isolation, explicit save, structured reopen and report ownership')
 const before=(await payload.count({collection:'events'})).totalDocs
 const proposal=await run('create_event',{title:'Integration verification event',startDate:new Date(Date.now()+86400000).toISOString()}) as unknown as Proposal
 assert.equal((await payload.count({collection:'events'})).totalDocs,before)
 const decision={id:proposal.id,nonce:proposal.nonce,decision:'confirm' as const}
 const result=await decideAction(decision,ctx) as {id:number}
 created.push({collection:'events',id:result.id})
 assert.equal((await payload.count({collection:'events'})).totalDocs,before+1)
 await decideAction(decision,ctx)
 assert.equal((await payload.count({collection:'events'})).totalDocs,before+1)
 console.info('PASS proposal isolation, confirmation, persistence and replay protection')
 const task=await run('create_task',{title:'Integration follow-up',contactId:String((await payload.find({collection:'contacts',limit:1})).docs[0].id)}) as unknown as Proposal
 const taskResult=await decideAction({id:task.id,nonce:task.nonce,decision:'confirm'},ctx) as {id:number}
 created.push({collection:'tasks',id:taskResult.id});console.info('PASS task creation')
 if(process.env.OLLAMA_API_KEY){
   const provider=new OllamaProvider()
   for(const [prompt,expectedKind,context] of [
     ['Find Anna Müller.','records',undefined],
     ['How many people registered for this event?','event',{currentCollection:'events',currentRecordId:String(event.id)}],
     ['Use registration_statistics to count registration activity this month.','statistics',undefined],
     ['Generate a KPI report for this month compared with last month.','kpi',undefined],
     ['Prepare an event called Live AI Verification tomorrow at 18:00.','proposal',undefined],
   ] as const){
     const events:ChatEvent[]=[]
     await runCopilot({messages:[{role:'user',content:prompt}],timezone:'Europe/Vienna',context},ctx,provider,e=>events.push(e))
     const card=events.find(e=>e.type==='card'&&((e.data as {kind?:string}).kind===expectedKind||(expectedKind==='statistics'&&(e.data as {kind?:string}).kind==='kpi')))
     assert(card,'Live flow did not return '+expectedKind+': '+JSON.stringify(events))
     if(card.type==='card' && expectedKind==='records')assert(Number((card.data as {total:number}).total)>0,'Live search returned no matches'); console.info('PASS LIVE '+expectedKind)
     if(card.type==='card'&&expectedKind==='proposal'){
       const p=card.data as Proposal
       const saved=await decideAction({id:p.id,nonce:p.nonce,decision:'confirm'},ctx) as {id:number}
       created.push({collection:'events',id:saved.id})
       assert((await payload.findByID({collection:'events',id:saved.id})).title.includes('Verification'))
       console.info('PASS LIVE confirmation → database')
     }
   }
 } else console.info('SKIP live Ollama checks: missing OLLAMA_API_KEY')
} finally {
 for(const record of created.reverse())await payload.delete({...record,overrideAccess:true})
 await payload.destroy()
}
process.exit(0)
