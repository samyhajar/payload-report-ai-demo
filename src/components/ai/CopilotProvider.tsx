'use client'
import { useAuth } from '@payloadcms/ui'
import { usePathname } from 'next/navigation'
import { useEffect, useRef, useState } from 'react'
import { RichCard, type CardData } from './cards'
import type { ChatEvent } from '../../ai/orchestrator'
type Message = { role:'user'|'assistant'; content:string; cards?:CardData[]; error?:string }
const quickActions = [
  ['＋','Create an event','Help me create an event.'],
  ['⌕','Find a contact','Find Anna Müller.'],
  ['✓','Create a task','Help me create a follow-up task.'],
  ['↗','Analyze registrations','How many people registered this month?'],
  ['▦','Create KPI report','Generate a KPI report for this month compared with last month.'],
]
export function CopilotProvider({ children }: { children: React.ReactNode }) {
  const { user } = useAuth()
  const pathname = usePathname()
  const [open,setOpen] = useState(false), [messages,setMessages] = useState<Message[]>([])
  const [input,setInput] = useState(''), [busy,setBusy] = useState(false), [status,setStatus] = useState('')
  const [dismissed,setDismissed] = useState(''), [recordLabel,setRecordLabel] = useState('')
  const inputRef = useRef<HTMLTextAreaElement>(null), endRef = useRef<HTMLDivElement>(null), buttonRef = useRef<HTMLButtonElement>(null)
  const abortRef = useRef<AbortController|null>(null)
  const match = pathname.match(/^\/admin\/collections\/(events|contacts|organizations|tasks|registrations)(?:\/(\d+))?/)
  const collection = match?.[1], recordId = match?.[2]
  const context = collection && dismissed!==pathname ? { currentCollection:collection, ...(recordId ? {currentRecordId:recordId} : {}) } : undefined
  useEffect(()=>{ setRecordLabel(''); if(!collection||!recordId)return; const ctrl=new AbortController(); fetch(`/api/${collection}/${recordId}?depth=0`,{signal:ctrl.signal}).then(r=>r.ok?r.json():null).then(d=>{if(d)setRecordLabel(d.title||d.name||[d.firstName,d.lastName].filter(Boolean).join(' '))}).catch(()=>{}); return ()=>ctrl.abort() },[collection,recordId])
  useEffect(()=>{ if(open)inputRef.current?.focus() },[open])
  useEffect(()=>{ endRef.current?.scrollIntoView({behavior:'smooth',block:'end'}) },[messages,status])
  useEffect(()=>()=>abortRef.current?.abort(),[])
  useEffect(()=>{ setMessages([]); setOpen(false) },[user?.id])
  function close(){setOpen(false);buttonRef.current?.focus()}
  function result(data:CardData) {
    setMessages(prev=>[...prev,{role:'assistant',content:data.kind==='created'?data.message:data.kind==='cancelled'?data.message:'Action resolved.'}])
  }
  async function send(text=input) {
    if(busy||!text.trim())return
    const next:Message[]=[...messages,{role:'user',content:text.trim()}]
    setMessages([...next,{role:'assistant',content:'',cards:[]}]);setInput('');setBusy(true);setStatus('Thinking…')
    const ctrl = new AbortController();abortRef.current=ctrl;const responseIndex=next.length
    const receive = (event:ChatEvent) => {
      if(event.type==='status'){setStatus(event.message);return}
      setMessages(prev=>{const copy=[...prev],last={...copy[responseIndex]};if(event.type==='message')last.content=event.content;if(event.type==='card')last.cards=[...(last.cards||[]),event.data as CardData];if(event.type==='error')last.error=event.message;copy[responseIndex]=last;return copy})
    }
    try {
      const history = next.map(m=>({role:m.role,content:[m.content,m.cards?.length?JSON.stringify(m.cards.map(c=>c.kind==='proposal'?{kind:c.kind,tool:c.tool,arguments:c.arguments}:c)):null].filter(Boolean).join('\n').slice(0,6000)})).filter(m=>m.content)
      const response=await fetch('/api/ai',{method:'POST',headers:{'Content-Type':'application/json'},signal:ctrl.signal,body:JSON.stringify({messages:history,timezone:Intl.DateTimeFormat().resolvedOptions().timeZone,context})})
      if(!response.ok){const data=await response.json();throw new Error(data.error||'The request failed.')}
      const reader=response.body?.getReader();if(!reader)throw new Error('No response received.')
      const decoder=new TextDecoder();let buffer=''
      while(true){const {done,value}=await reader.read();if(done)break;buffer+=decoder.decode(value,{stream:true});const lines=buffer.split('\n');buffer=lines.pop()||'';for(const line of lines)if(line)receive(JSON.parse(line))}
      buffer+=decoder.decode();if(buffer.trim())receive(JSON.parse(buffer))
    } catch(e) { receive({type:'error',message:e instanceof Error&&e.name==='AbortError'?'Request stopped.':e instanceof Error?e.message:'Connection lost. Please try again.'}) }
    finally{setBusy(false);setStatus('');abortRef.current=null;inputRef.current?.focus()}
  }
  return <>{children}{user&&<div className="copilot-root">
    {!open&&<button ref={buttonRef} className="copilot-launch" aria-label="Open AI Copilot" onClick={()=>setOpen(true)}><span>✦</span> Ask Copilot</button>}
    {open&&<aside className="copilot-panel" role="dialog" aria-modal="false" aria-label="AI Copilot" onKeyDown={e=>{if(e.key==='Escape')close()}}>
      <header className="copilot-header"><div className="copilot-avatar">✦</div><div><strong>AI Copilot</strong><span>Your CRM, in conversation</span></div><button title="New conversation" aria-label="New conversation" disabled={busy} onClick={()=>setMessages([])}>＋</button><button aria-label="Close copilot" onClick={close}>×</button></header>
      <div className="copilot-connection"><span/> PAYLOAD WORKSPACE <span className="copilot-tag">PROTOTYPE</span></div>
      {context&&<div className="copilot-context"><span>Context · {recordLabel||collection}{!recordLabel&&recordId?` #${recordId}`:''}</span><button aria-label="Remove context" onClick={()=>setDismissed(pathname)}>×</button></div>}
      <div className="copilot-body" aria-live="polite" aria-relevant="additions text">
        {!messages.length&&<div className="copilot-welcome"><div className="copilot-orb">✦</div><div className="copilot-eyebrow">FIND. ACT. UNDERSTAND.</div><h2>How can I<br/>help you?</h2><p>A clearer view of your relationships,<br/>events, and what comes next.</p><div className="copilot-quick">{quickActions.map(([icon,label,prompt])=><button key={label} onClick={()=>send(prompt)}><span>{icon}</span>{label}<b>↗</b></button>)}</div></div>}
        {messages.map((message,i)=><article className={`copilot-message copilot-${message.role}`} key={i}>{message.content&&<p>{message.content}</p>}{message.cards?.map((data,j)=><RichCard key={j} data={data} onResult={data=>{setMessages(prev=>prev.map((m,index)=>index===i?{...m,cards:m.cards?.map((card,k)=>k===j?data:card)}:m));result(data)}}/>)}{message.error&&<div role="alert" className="copilot-error">{message.error}</div>}</article>)}
        {busy&&<div className="copilot-loading" role="status"><span className="copilot-pulse"/> {status}</div>}
        <div ref={endRef}/>
      </div>
      <footer className="copilot-footer"><form onSubmit={e=>{e.preventDefault();void send()}}><textarea ref={inputRef} value={input} onChange={e=>setInput(e.target.value)} aria-label="Ask anything" placeholder="Ask anything…" rows={2} maxLength={6000} onKeyDown={e=>{if(e.key==='Enter'&&!e.shiftKey&&!e.nativeEvent.isComposing){e.preventDefault();void send()}}}/>{busy?<button type="button" aria-label="Stop request" onClick={()=>abortRef.current?.abort()}>■</button>:<button type="submit" aria-label="Send message" disabled={!input.trim()}>↑</button>}</form><p>You're in control. Changes always need your approval.</p></footer>
    </aside>}
  </div>}</>
}
