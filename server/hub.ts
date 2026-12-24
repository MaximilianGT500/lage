import type { SourceId, SourceInfo } from '../shared/types.ts'
import { UpstreamError } from './http.ts'

export interface Source<T> {
  id: SourceId
  name: string
  what: string
  url: string
  license: string
  licenseUrl?: string
  every: number
  configured?: boolean
  load: (previous: T | null) => Promise<T>
}

interface Entry {
  source: Source<unknown>
  value: unknown
  updatedAt: number | null
  checkedAt: number | null
  error: string | null
  failures: number
  timer: ReturnType<typeof setTimeout> | undefined
}

export type Listener = (id: SourceId) => void

export interface Hub {
  add<T>(source: Source<T>): void
  get<T>(id: SourceId): T | null
  info(id: SourceId): SourceInfo
  list(): SourceInfo[]
  refresh(id: SourceId): Promise<void>
  start(): void
  stop(): void
  subscribe(listener: Listener): () => void
}

const MINUTE = 60_000

export function createHub(log: (text: string) => void = console.log): Hub {
  const entries = new Map<SourceId, Entry>()
  const listeners = new Set<Listener>()
  let running = false

  const entry = (id: SourceId) => {
    const found = entries.get(id)
    if (!found) throw new Error(`Unbekannte Quelle ${id}`)
    return found
  }

  const plan = (item: Entry, delay: number) => {
    if (!running) return
    clearTimeout(item.timer)
    item.timer = setTimeout(() => void cycle(item), delay)
    item.timer.unref?.()
  }

  async function refresh(item: Entry) {
    const { source } = item
    let pause = source.every
    try {
      item.value = await source.load(item.value)
      item.updatedAt = Date.now()
      if (item.error) log(`${source.id}: wieder da`)
      item.error = null
      item.failures = 0
    } catch (cause) {
      const message = cause instanceof UpstreamError ? cause.message : 'Die Daten ließen sich nicht lesen'
      if (item.error !== message)
        log(`${source.id}: ${cause instanceof UpstreamError ? message : cause instanceof Error ? cause.stack : String(cause)}`)
      item.error = message
      item.failures++
      const asked = cause instanceof UpstreamError && cause.retryAfter ? cause.retryAfter * 1000 : 0
      pause = Math.max(asked, Math.min(source.every, MINUTE * 2 ** Math.min(item.failures - 1, 5)))
    }
    item.checkedAt = Date.now()
    for (const listener of listeners) listener(source.id)
    return pause
  }

  async function cycle(item: Entry) {
    const pause = await refresh(item)
    plan(item, pause * (0.95 + Math.random() * 0.1))
  }

  const info = (id: SourceId): SourceInfo => {
    const { source, updatedAt, checkedAt, error } = entry(id)
    return {
      id,
      name: source.name,
      what: source.what,
      url: source.url,
      license: source.license,
      licenseUrl: source.licenseUrl ?? null,
      intervalSeconds: Math.round(source.every / 1000),
      configured: source.configured ?? true,
      updatedAt,
      checkedAt,
      error,
      stale: updatedAt === null || Date.now() - updatedAt > Math.max(source.every * 3, 5 * MINUTE),
    }
  }

  return {
    add: (source) =>
      void entries.set(source.id, {
        source: source as unknown as Source<unknown>,
        value: null,
        updatedAt: null,
        checkedAt: null,
        error: null,
        failures: 0,
        timer: undefined,
      }),
    get: <T>(id: SourceId) => entry(id).value as T | null,
    info,
    list: () => [...entries.keys()].map(info),
    refresh: async (id) => void (await refresh(entry(id))),
    start() {
      running = true
      let delay = 0
      for (const item of entries.values()) {
        if (item.source.configured === false) continue
        plan(item, delay)
        delay += 250
      }
    },
    stop() {
      running = false
      for (const item of entries.values()) clearTimeout(item.timer)
    },
    subscribe(listener) {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
  }
}
