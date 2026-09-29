'use client'
import ReactMarkdown, { defaultUrlTransform } from 'react-markdown'
import remarkGfm from 'remark-gfm'

function safeURL(url: string) {
  if (url.startsWith('/') || url.startsWith('#')) return url
  try {
    const parsed = new URL(url)
    return ['http:', 'https:', 'mailto:'].includes(parsed.protocol) ? defaultUrlTransform(url) : ''
  } catch {
    return ''
  }
}

export function Markdown({ children, className = '' }: { children: string; className?: string }) {
  return <div className={`assistant-markdown ${className}`}><ReactMarkdown remarkPlugins={[remarkGfm]} skipHtml urlTransform={safeURL}>{children}</ReactMarkdown></div>
}
