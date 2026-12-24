import { useCallback, useEffect, useSyncExternalStore } from 'react'
import type { Answer, SourceId } from '../../shared/types.ts'
import { createStore } from './store.ts'

export type Connection = 'connecting' | 'live' | 'lost'

export const connection = createStore<Connection>('connecting')

export class DataError extends Error {
  readonly code: string
  readonly retryAfter: number
  constructor(message: string, code: string, retryAfter: number) {
    super(message)
    this.code = code
    this.retryAfter = retryAfter
  }
}

interface Entry {
  answer: Answer<unknown> | null
  error: DataError | null
  loading: boolean
  loadedAt: number
}

const blank: Entry = { answer: null, error: null, loading: true, loadedAt: 0 }
const entries = new Map<string, Entry>()
const watchers = new Map<string, Set<() => void>>()
const running = new Map<string, Promise<void>>()

const update = (path: string, patch: Partial<Entry>) => {
  entries.set(path, { ...(entries.get(path) ?? blank), ...patch })
  for (const watcher of watchers.get(path) ?? []) watcher()
}

export type Transport = (path: string) => Response | Promise<Response>

let transport: Transport = (path) => fetch(path, { headers: { accept: 'application/json' } })

export const useTransport = (next: Transport) => {
  transport = next
}

export async function request<T>(path: string): Promise<Answer<T>> {
  let response: Response
  try {
    response = await transport(path)
  } catch {
    throw new DataError('Der Server antwortet nicht. Prüf deine Verbindung und versuch es noch einmal.', 'offline', 0)
  }
  const body = (await response.json().catch(() => null)) as (Answer<T> & { error?: { code: string; message: string } }) | null
  if (!response.ok || !body)
    throw new DataError(
      body?.error?.message ?? `Der Server antwortet mit ${response.status}. Versuch es gleich noch einmal.`,
      body?.error?.code ?? 'internal',
      Number(response.headers.get('retry-after') ?? 0),
    )
  return body
}

function refresh(path: string) {
  const open = running.get(path)
  if (open) return open
  const work = request(path)
    .then((answer) => update(path, { answer, error: null, loading: false, loadedAt: Date.now() }))
    .catch((error: unknown) =>
      update(path, {
        error: error instanceof DataError ? error : new DataError('Die Antwort ließ sich nicht lesen.', 'internal', 0),
        loading: false,
        loadedAt: Date.now(),
      }),
    )
    .finally(() => running.delete(path))
  running.set(path, work)
  return work
}

const shared: Record<string, SourceId[]> = {
  power: ['power', 'frequency'],
  services: ['services', 'health', 'network'],
  map: ['warnings', 'traffic', 'water', 'quakes', 'weather', 'air'],
}

const onDemand = /^\/data\/(stations|forecast|places)\b/

const concerns = (path: string, sources: SourceId[]) => {
  if (onDemand.test(path)) return false
  const topic = /^\/data\/(\w+)/.exec(path)?.[1] ?? ''
  if (topic === 'status' || topic === 'sources') return true
  return (shared[topic] ?? [topic as SourceId]).some((id) => sources.includes(id))
}

const waiting = new Set<SourceId>()
let timer: ReturnType<typeof setTimeout> | undefined

function announce(sources: SourceId[]) {
  for (const source of sources) waiting.add(source)
  timer ??= setTimeout(() => {
    timer = undefined
    const changed = [...waiting]
    waiting.clear()
    if (document.hidden) {
      for (const source of changed) missed.add(source)
      return
    }
    for (const [path, set] of watchers) if (set.size && concerns(path, changed)) void refresh(path)
  }, 1500)
}

const missed = new Set<SourceId>()

const refreshAll = () => {
  for (const [path, set] of watchers) if (set.size && !onDemand.test(path)) void refresh(path)
}

export function connect() {
  const source = new EventSource('/data/stream')
  source.addEventListener('ready', () => {
    if (connection.get() === 'lost') refreshAll()
    connection.set('live')
  })
  source.addEventListener('update', (event) =>
    announce((JSON.parse((event as MessageEvent<string>).data) as { sources: SourceId[] }).sources),
  )
  source.addEventListener('error', () => connection.set('lost'))
  const poll = setInterval(() => {
    if (!document.hidden && connection.get() !== 'live') refreshAll()
  }, 60_000)
  const wake = () => {
    if (document.hidden || !missed.size) return
    const changed = [...missed]
    missed.clear()
    announce(changed)
  }
  document.addEventListener('visibilitychange', wake)
  return () => {
    source.close()
    clearInterval(poll)
    document.removeEventListener('visibilitychange', wake)
  }
}

export function useData<T>(path: string | null) {
  const subscribe = useCallback(
    (listener: () => void) => {
      if (!path) return () => undefined
      const set = watchers.get(path) ?? new Set()
      watchers.set(path, set)
      set.add(listener)
      return () => void set.delete(listener)
    },
    [path],
  )
  const entry = useSyncExternalStore(subscribe, () => (path ? (entries.get(path) ?? blank) : blank))
  useEffect(() => {
    if (path && Date.now() - (entries.get(path)?.loadedAt ?? 0) > 10_000) void refresh(path)
  }, [path])
  const reload = useCallback(() => {
    if (!path) return
    update(path, { loading: true, error: null })
    void refresh(path)
  }, [path])
  const answer = entry.answer as Answer<T> | null
  return { data: answer?.data ?? null, answer, error: entry.error, loading: path !== null && entry.loading, reload }
}
