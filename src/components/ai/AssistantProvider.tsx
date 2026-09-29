'use client'
import { useAuth } from '@payloadcms/ui'
import { usePathname } from 'next/navigation'
import { useEffect, useRef, useState } from 'react'
import { RichCard, type CardData } from './cards'
import type { ChatEvent } from '../../ai/orchestrator'
import { Markdown } from '../Markdown'

type Message = { role: 'user' | 'assistant'; content: string; cards?: CardData[]; error?: string }
type PublicSettings = { enabled: boolean; assistantName: string; organizationName: string; showFloatingButton: boolean; welcomeMessage: string }
const defaults: PublicSettings = { enabled: true, assistantName: 'AI Assistant', organizationName: '', showFloatingButton: true, welcomeMessage: 'How can I help you?' }
const quickActions = [
  ['＋', 'Create an event', 'Help me create an event.'],
  ['⌕', 'Find a contact', 'Find Anna Müller.'],
  ['✓', 'Create a task', 'Help me create a follow-up task.'],
  ['↗', 'Analyze registrations', 'How many people registered this month?'],
  ['□', 'View available data', 'What collections can you access?'],
]

export function AssistantProvider({ children }: { children: React.ReactNode }) {
  const { user } = useAuth()
  const pathname = usePathname()
  const [settings, setSettings] = useState<PublicSettings>(defaults)
  const [open, setOpen] = useState(false), [messages, setMessages] = useState<Message[]>([])
  const [maximized, setMaximized] = useState(false)
  const [input, setInput] = useState(''), [busy, setBusy] = useState(false), [status, setStatus] = useState('')
  const [dismissed, setDismissed] = useState(''), [recordLabel, setRecordLabel] = useState('')
  const inputRef = useRef<HTMLTextAreaElement>(null), endRef = useRef<HTMLDivElement>(null), buttonRef = useRef<HTMLButtonElement>(null)
  const abortRef = useRef<AbortController | null>(null)
  const match = pathname.match(/^\/admin\/collections\/([^/?#]+)(?:\/([^/?#]+))?/)
  const collection = match?.[1], matchedID = match?.[2], recordId = matchedID === 'create' ? undefined : matchedID
  const context = collection && dismissed !== pathname ? { currentCollection: collection, ...(recordId ? { currentRecordId: recordId } : {}) } : undefined

  useEffect(() => {
    if (!user) return
    const ctrl = new AbortController()
    fetch('/api/ai/settings', { method: 'POST', signal: ctrl.signal }).then(response => response.ok ? response.json() : null).then(value => {
      if (value) setSettings(value)
    }).catch(() => undefined)
    return () => ctrl.abort()
  }, [user])
  useEffect(() => {
    setRecordLabel('')
    if (!collection || !recordId) return
    const ctrl = new AbortController()
    fetch(`/api/${collection}/${encodeURIComponent(recordId)}?depth=0`, { signal: ctrl.signal }).then(response => response.ok ? response.json() : null).then(data => {
      if (data) setRecordLabel(data.title || data.name || [data.firstName, data.lastName].filter(Boolean).join(' '))
    }).catch(() => undefined)
    return () => ctrl.abort()
  }, [collection, recordId])
  useEffect(() => { if (open) inputRef.current?.focus() }, [open])
  useEffect(() => { endRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' }) }, [messages, status])
  useEffect(() => () => abortRef.current?.abort(), [])
  useEffect(() => { setMessages([]); setOpen(false) }, [user?.id])
  useEffect(() => { if (!settings.enabled || !settings.showFloatingButton) setOpen(false) }, [settings.enabled, settings.showFloatingButton])

  function close() { setOpen(false); buttonRef.current?.focus() }
  function result(data: CardData) {
    setMessages(previous => [...previous, { role: 'assistant', content: data.kind === 'created' ? data.message : data.kind === 'cancelled' ? data.message : 'Action resolved.' }])
  }
  async function send(text = input) {
    if (busy || !text.trim()) return
    const next: Message[] = [...messages, { role: 'user', content: text.trim() }]
    setMessages([...next, { role: 'assistant', content: '', cards: [] }]); setInput(''); setBusy(true); setStatus('Thinking…')
    const ctrl = new AbortController(); abortRef.current = ctrl; const responseIndex = next.length
    const receive = (event: ChatEvent) => {
      if (event.type === 'status') { setStatus(event.message); return }
      setMessages(previous => {
        const copy = [...previous], last = { ...copy[responseIndex] }
        if (event.type === 'message') last.content = event.content
        if (event.type === 'card') last.cards = [...(last.cards || []), event.data as CardData]
        if (event.type === 'error') last.error = event.message
        copy[responseIndex] = last
        return copy
      })
    }
    try {
      const history = next.map(message => ({ role: message.role, content: [message.content, message.cards?.length ? JSON.stringify(message.cards.map(card => card.kind === 'proposal' ? { kind: card.kind, tool: card.tool, arguments: card.arguments } : card)) : null].filter(Boolean).join('\n').slice(0, 6000) })).filter(message => message.content)
      const response = await fetch('/api/ai', { method: 'POST', headers: { 'Content-Type': 'application/json' }, signal: ctrl.signal, body: JSON.stringify({ messages: history, timezone: Intl.DateTimeFormat().resolvedOptions().timeZone, context }) })
      if (!response.ok) { const data = await response.json(); throw new Error(data.error || 'The request failed.') }
      const reader = response.body?.getReader(); if (!reader) throw new Error('No response received.')
      const decoder = new TextDecoder(); let buffer = ''
      while (true) {
        const { done, value } = await reader.read(); if (done) break
        buffer += decoder.decode(value, { stream: true }); const lines = buffer.split('\n'); buffer = lines.pop() || ''
        for (const line of lines) if (line) receive(JSON.parse(line))
      }
      buffer += decoder.decode(); if (buffer.trim()) receive(JSON.parse(buffer))
    } catch (error) {
      receive({ type: 'error', message: error instanceof Error && error.name === 'AbortError' ? 'Request stopped.' : error instanceof Error ? error.message : 'Connection lost. Please try again.' })
    } finally {
      setBusy(false); setStatus(''); abortRef.current = null; inputRef.current?.focus()
    }
  }

  const visible = Boolean(user && settings.enabled && settings.showFloatingButton)
  return <>{children}{visible && <div className="assistant-root">
    {!open && <button ref={buttonRef} className="assistant-launch" aria-label={`Open ${settings.assistantName}`} onClick={() => setOpen(true)}><span>✦</span> Ask Assistant</button>}
    {open && <aside className={`assistant-panel${maximized ? ' assistant-panel--maximized' : ''}`} role="dialog" aria-modal="false" aria-label={settings.assistantName} onKeyDown={event => { if (event.key === 'Escape') close() }}>
      <header className="assistant-header"><div className="assistant-avatar">✦</div><div><strong>{settings.assistantName}</strong><span>{settings.organizationName || 'Your Payload workspace'}</span></div><button title="New conversation" aria-label="New conversation" disabled={busy} onClick={() => setMessages([])}>＋</button><button title={maximized ? 'Restore assistant' : 'Maximize assistant'} aria-label={maximized ? 'Restore assistant' : 'Maximize assistant'} onClick={() => setMaximized(value => !value)}>{maximized ? '↘' : '↗'}</button><button aria-label="Close assistant" onClick={close}>×</button></header>
      <div className="assistant-connection"><span /> PAYLOAD WORKSPACE <span className="assistant-tag">AI ASSISTANT</span></div>
      {context && <div className="assistant-context"><span>Context · {recordLabel || collection}{!recordLabel && recordId ? ` #${recordId}` : ''}</span><button aria-label="Remove context" onClick={() => setDismissed(pathname)}>×</button></div>}
      <div className="assistant-body" aria-live="polite" aria-relevant="additions text">
        {!messages.length && <div className="assistant-welcome"><div className="assistant-orb">✦</div><div className="assistant-eyebrow">FIND. ACT. UNDERSTAND.</div><h2>{settings.welcomeMessage}</h2><p>Explore your Payload data and prepare changes safely.</p><div className="assistant-quick">{quickActions.map(([icon, label, prompt]) => <button key={label} onClick={() => send(prompt)}><span>{icon}</span>{label}<b>↗</b></button>)}</div></div>}
        {messages.map((message, index) => <article className={`assistant-message assistant-${message.role}`} key={index}>{message.content && (message.role === 'assistant' ? <Markdown>{message.content}</Markdown> : <p>{message.content}</p>)}{message.cards?.map((data, cardIndex) => <RichCard key={cardIndex} data={data} onModify={draftId => { setInput(`Modify report ${draftId}: `); inputRef.current?.focus() }} onResult={nextData => { setMessages(previous => previous.map((item, itemIndex) => itemIndex === index ? { ...item, cards: item.cards?.map((card, currentCardIndex) => currentCardIndex === cardIndex ? nextData : card) } : item)); result(nextData) }} />)}{message.error && <div role="alert" className="assistant-error">{message.error}</div>}</article>)}
        {busy && <div className="assistant-loading" role="status"><span className="assistant-pulse" /> {status}</div>}
        <div ref={endRef} />
      </div>
      <footer className="assistant-footer"><form onSubmit={event => { event.preventDefault(); void send() }}><textarea ref={inputRef} value={input} onChange={event => setInput(event.target.value)} aria-label="Ask anything" placeholder="Ask anything…" rows={2} maxLength={6000} onKeyDown={event => { if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) { event.preventDefault(); void send() } }} />{busy ? <button type="button" aria-label="Stop request" onClick={() => abortRef.current?.abort()}>■</button> : <button type="submit" aria-label="Send message" disabled={!input.trim()}>↑</button>}</form><p>You’re in control. Changes always need your approval.</p></footer>
    </aside>}
  </div>}</>
}
