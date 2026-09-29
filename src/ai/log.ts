const secretKey = /password|token|nonce|secret|authorization|api.?key/i
function redact(value: unknown, depth = 0): unknown {
  if (depth > 4) return '[nested]'
  if (typeof value === 'string') return value.replace(/\b(?:sk-|Bearer\s+)\S+/gi, '[redacted]').slice(0, 300)
  if (Array.isArray(value)) return value.slice(0, 4).map(v => redact(v, depth+1))
  if (value && typeof value === 'object') return Object.fromEntries(Object.entries(value).map(([k,v]) => [k, secretKey.test(k) ? '[redacted]' : redact(v,depth+1)]))
  return value
}
export function log(event: string, data: Record<string, unknown>) {
  if (process.env.NODE_ENV !== 'production') console.info('[assistant]', event, JSON.stringify(redact(data)))
}
