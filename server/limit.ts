interface Bucket {
  tokens: number
  at: number
}

export interface Limiter {
  take(key: string, cost?: number): { ok: boolean; remaining: number; retryAfter: number }
}

export function createLimiter(perMinute: number, now: () => number = Date.now): Limiter {
  const buckets = new Map<string, Bucket>()
  const sweep = setInterval(() => {
    for (const [key, bucket] of buckets) if (now() - bucket.at > 120_000) buckets.delete(key)
  }, 60_000)
  sweep.unref?.()
  return {
    take(key, cost = 1) {
      const at = now()
      const bucket = buckets.get(key) ?? { tokens: perMinute, at }
      bucket.tokens = Math.min(perMinute, bucket.tokens + ((at - bucket.at) / 60_000) * perMinute)
      bucket.at = at
      const ok = bucket.tokens >= cost
      if (ok) bucket.tokens -= cost
      buckets.set(key, bucket)
      return { ok, remaining: Math.floor(bucket.tokens), retryAfter: ok ? 0 : Math.ceil(((cost - bucket.tokens) / perMinute) * 60) }
    },
  }
}

export function clientKey(address: string | undefined, forwarded: string | undefined, proxies: number) {
  const chain = [
    ...(forwarded
      ?.split(',')
      .map((entry) => entry.trim())
      .filter(Boolean) ?? []),
    address ?? '',
  ]
  const picked = proxies > 0 ? chain[Math.max(0, chain.length - 1 - proxies)]! : (address ?? '')
  const plain = picked.replace(/^::ffff:/i, '')
  if (!plain.includes(':')) return plain || 'unbekannt'
  const [head = '', tail] = plain.split('::')
  const left = head.split(':').filter(Boolean)
  const right = tail?.split(':').filter(Boolean) ?? []
  const groups =
    tail === undefined ? left : [...left, ...Array.from({ length: Math.max(0, 8 - left.length - right.length) }, () => '0'), ...right]
  return groups.slice(0, 4).join(':')
}
