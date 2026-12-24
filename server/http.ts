import { config } from './config.ts'
import { version } from './files.ts'

export class UpstreamError extends Error {
  readonly retryAfter: number | null
  constructor(message: string, retryAfter: number | null = null) {
    super(message)
    this.name = 'UpstreamError'
    this.retryAfter = retryAfter
  }
}

export class BusyError extends Error {
  readonly seconds: number
  constructor(seconds: number, reason: string) {
    super(`${reason}. Weiter geht es in ${seconds} Sekunden.`)
    this.name = 'BusyError'
    this.seconds = seconds
  }
}

const agent = `Lage/${version} (${[`+${config.publicUrl || 'https://github.com/MaximilianGT500/lage'}`, config.contact].filter(Boolean).join('; ')})`
const LIMIT = 24 * 1024 * 1024

export type Fetcher = (url: string, init?: RequestInit) => Promise<Response>

let fetcher: Fetcher = (url, init) => fetch(url, init)

export const useFetcher = (next: Fetcher) => {
  fetcher = next
}

export async function request(url: string, { timeout = 20_000, ...init }: RequestInit & { timeout?: number } = {}) {
  return fetcher(url, {
    redirect: 'follow',
    ...init,
    headers: { 'user-agent': agent, ...init.headers },
    signal: AbortSignal.timeout(timeout),
  })
}

const place = (url: string) => new URL(url).hostname

const wait = (header: string | null) => {
  if (!header) return null
  const seconds = Number(header)
  if (Number.isFinite(seconds)) return seconds
  const at = Date.parse(header)
  return Number.isNaN(at) ? null : Math.max(0, Math.round((at - Date.now()) / 1000))
}

async function limited(response: Response) {
  const reader = response.body?.getReader()
  if (!reader) return ''
  const decoder = new TextDecoder()
  const parts: string[] = []
  let size = 0
  for (;;) {
    const { done, value } = await reader.read()
    if (done) return parts.join('') + decoder.decode()
    size += value.byteLength
    if (size > LIMIT) {
      await reader.cancel()
      return null
    }
    parts.push(decoder.decode(value, { stream: true }))
  }
}

export async function load(url: string, options?: RequestInit & { timeout?: number }) {
  let response: Response
  try {
    response = await request(url, options)
  } catch (cause) {
    const timedOut = cause instanceof Error && cause.name === 'TimeoutError'
    throw new UpstreamError(timedOut ? `${place(url)} hat nicht rechtzeitig geantwortet` : `${place(url)} ist nicht erreichbar`)
  }
  if (!response.ok) {
    await response.body?.cancel()
    throw new UpstreamError(`${place(url)} antwortet mit ${response.status}`, wait(response.headers.get('retry-after')))
  }
  const body = await limited(response).catch(() => {
    throw new UpstreamError(`${place(url)} hat die Verbindung abgebrochen`)
  })
  if (body === null) throw new UpstreamError(`${place(url)} liefert zu viele Daten`)
  return body
}

export async function loadJson<T>(url: string, options?: RequestInit & { timeout?: number }) {
  const body = await load(url, options)
  try {
    return JSON.parse(body) as T
  } catch {
    throw new UpstreamError(`${place(url)} liefert kein gültiges JSON`)
  }
}

export async function pool<T, R>(items: T[], size: number, work: (item: T) => Promise<R>) {
  const results: PromiseSettledResult<R>[] = []
  let next = 0
  await Promise.all(
    Array.from({ length: Math.min(size, items.length) }, async () => {
      while (next < items.length) {
        const index = next++
        try {
          results[index] = { status: 'fulfilled', value: await work(items[index]!) }
        } catch (reason) {
          results[index] = { status: 'rejected', reason }
        }
      }
    }),
  )
  return results
}
