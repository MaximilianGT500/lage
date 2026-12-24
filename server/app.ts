import { existsSync } from 'node:fs'
import { readFile } from 'node:fs/promises'
import { createHash } from 'node:crypto'
import { getConnInfo } from '@hono/node-server/conninfo'
import { serveStatic } from '@hono/node-server/serve-static'
import { Hono, type Context } from 'hono'
import { compress } from 'hono/compress'
import { streamSSE } from 'hono/streaming'
import type {
  Air,
  Answer,
  CityWeather,
  Frequency,
  Gas,
  Gauge,
  Health,
  MapData,
  Network,
  Place,
  Quake,
  SourceId,
  TrafficItem,
} from '../shared/types.ts'
import { config } from './config.ts'
import { findPlaces, nearestPlace } from './geo.ts'
import { BusyError, UpstreamError } from './http.ts'
import type { Hub } from './hub.ts'
import { clientKey, createLimiter } from './limit.ts'
import { fuelHistory, type createStationSearch } from './sources/fuel.ts'
import { gasHistory } from './sources/gas.ts'
import { lookAhead, type OutlookData, type PowerData } from './sources/power.ts'
import type { ServiceData } from './sources/services.ts'
import type { WarningData } from './sources/warnings.ts'
import type { createForecast } from './sources/weather.ts'
import { activeWarnings, createStatus } from './status.ts'
import type { Store } from './store.ts'
import { HOUR } from './time.ts'

class Problem extends Error {
  readonly status: 400 | 403 | 404 | 429 | 503
  readonly code: string
  readonly retryAfter: number
  constructor(status: 400 | 403 | 404 | 429 | 503, code: string, message: string, retryAfter = 0) {
    super(message)
    this.status = status
    this.code = code
    this.retryAfter = retryAfter
  }
}

interface Parts {
  hub: Hub
  store: Store
  search: ReturnType<typeof createStationSearch>
  forecast: ReturnType<typeof createForecast>
  root?: string
  allow?: typeof fromOwnSite
}

const direct = [
  'platforms',
  'fuel',
  'traffic',
  'roadworks',
  'weather',
  'uv',
  'avalanches',
  'air',
  'pollen',
  'water',
  'radiation',
  'quakes',
  'space',
  'hospitals',
  'infections',
  'economy',
  'holidays',
  'recalls',
  'security',
  'exploited',
] as const satisfies SourceId[]

const hostOf = (address: string | undefined) => {
  if (!address) return null
  try {
    return new URL(address).host
  } catch {
    return null
  }
}

export function fromOwnSite(header: (name: string) => string | undefined) {
  const site = header('sec-fetch-site')
  if (site) return site === 'same-origin'
  const sender = hostOf(header('origin') ?? header('referer'))
  return sender !== null && (sender === header('host') || sender === hostOf(config.publicUrl))
}

export function createApp({ hub, store, search, forecast, root = 'dist', allow = fromOwnSite }: Parts) {
  const app = new Hono()
  const limiter = createLimiter(config.requestsPerMinute)
  const streams = new Map<string, number>()

  const client = (context: Context) => {
    let address: string | undefined
    try {
      address = getConnInfo(context).remote.address
    } catch {
      address = undefined
    }
    return clientKey(address, context.req.header('x-forwarded-for'), config.proxies)
  }

  const send = (context: Context, body: unknown, maxAge = 15) => {
    const text = JSON.stringify(body)
    const tag = `"${createHash('sha1').update(text).digest('base64url')}"`
    context.header('cache-control', `private, max-age=${maxAge}`)
    context.header('etag', tag)
    if (
      context.req
        .header('if-none-match')
        ?.split(/\s*,\s*/)
        .some((entry) => entry.replace(/^W\//, '') === tag)
    )
      return context.body(null, 304)
    context.header('content-type', 'application/json; charset=utf-8')
    return context.body(text)
  }

  const answer = <T>(context: Context, id: SourceId, data: T, maxAge?: number) => {
    const { name, url, license, licenseUrl, updatedAt, stale } = hub.info(id)
    return send(context, { data, updatedAt, stale, source: { name, url, license, licenseUrl } } satisfies Answer<T>, maxAge)
  }

  const need = <T>(id: SourceId): T => {
    const value = hub.get<T>(id)
    if (value !== null) return value
    const info = hub.info(id)
    if (!info.configured) throw new Problem(503, 'not_configured', 'Für diese Quelle ist auf diesem Server kein Schlüssel eingerichtet.')
    throw new Problem(
      503,
      'unavailable',
      info.error ? `${info.error}. Wir versuchen es weiter.` : 'Die Quelle wird gerade zum ersten Mal abgefragt.',
      10,
    )
  }

  const integer = (context: Context, name: string, fallback: number, least: number, most: number) => {
    const raw = context.req.query(name)
    if (raw === undefined || raw === '') return fallback
    const value = Number(raw)
    if (!Number.isInteger(value) || value < least || value > most)
      throw new Problem(400, 'invalid_parameter', `„${name}“ muss eine ganze Zahl von ${least} bis ${most} sein.`)
    return value
  }

  app.use('*', compress())
  app.use('*', async (context, next) => {
    await next()
    context.header('x-content-type-options', 'nosniff')
    context.header('referrer-policy', 'strict-origin-when-cross-origin')
    context.header('permissions-policy', 'geolocation=(self), camera=(), microphone=()')
    context.header('x-frame-options', 'DENY')
    context.header(
      'content-security-policy',
      "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self' data:; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'",
    )
  })

  app.use('/data/*', async (context, next) => {
    context.header('vary', 'sec-fetch-site')
    if (!allow((name) => context.req.header(name))) throw new Problem(403, 'restricted', 'Diese Daten sind nur für die Website da.')
    const { ok, retryAfter } = limiter.take(client(context))
    if (!ok) throw new Problem(429, 'rate_limited', `Zu viele Anfragen. Versuch es in ${retryAfter} Sekunden noch einmal.`, retryAfter)
    return next()
  })

  app.onError((cause, context) => {
    const problem =
      cause instanceof Problem
        ? cause
        : cause instanceof BusyError
          ? new Problem(503, 'busy', cause.message, cause.seconds)
          : cause instanceof UpstreamError
            ? new Problem(503, 'unavailable', `${cause.message}.`, cause.retryAfter ?? 30)
            : null
    if (!problem) console.error(cause)
    if (problem?.retryAfter) context.header('retry-after', String(problem.retryAfter))
    context.header('cache-control', 'no-store')
    return context.json(
      {
        error: {
          code: problem?.code ?? 'internal',
          message: problem?.message ?? 'Der Server hat einen Fehler gemacht. Versuch es gleich noch einmal.',
        },
      },
      problem?.status ?? 500,
    )
  })

  app.get('/healthz', (context) =>
    context.json({ ok: true, ready: hub.list().every((source) => !source.configured || source.checkedAt !== null) }),
  )

  app.get('/data/status', (context) => {
    const updatedAt = Math.max(0, ...hub.list().map((source) => source.updatedAt ?? 0)) || null
    return send(
      context,
      {
        data: createStatus(hub),
        updatedAt,
        stale: hub.info('warnings').stale,
        source: { name: 'Lage, aus allen Quellen', url: '/quellen', license: 'Siehe Quellen' },
      },
      10,
    )
  })

  app.get('/data/warnings', (context) => {
    need<WarningData>('warnings')
    return answer(context, 'warnings', activeWarnings(hub))
  })

  app.get('/data/warnings/:id', (context) => {
    const data = need<WarningData>('warnings')
    const id = context.req.param('id')
    const warning = data.warnings.find((entry) => entry.id === id)
    if (!warning) throw new Problem(404, 'not_found', 'Diese Warnung gibt es nicht mehr. Sie ist abgelaufen oder wurde zurückgenommen.')
    return answer(context, 'warnings', { ...warning, rings: data.shapes.get(id)?.rings ?? [] })
  })

  app.get('/data/services', (context) => {
    const { offline, services } = need<ServiceData>('services')
    return answer(context, 'services', { offline, services, health: hub.get<Health>('health'), network: hub.get<Network>('network') })
  })

  app.get('/data/power', (context) => {
    const frequency = hub.info('frequency').stale ? null : hub.get<Frequency>('frequency')
    return answer(context, 'power', { ...need<PowerData>('power').now, frequency })
  })

  app.get('/data/power/history', (context) => {
    const from = Date.now() - integer(context, 'hours', 48, 1, 168) * HOUR
    const { load, prices } = need<PowerData>('power').history
    return answer(
      context,
      'power',
      { load: load.filter((point) => point.at >= from), prices: prices.filter((point) => point.at >= from) },
      60,
    )
  })

  app.get('/data/outlook', (context) => answer(context, 'outlook', lookAhead(need<OutlookData>('outlook')), 60))
  app.get('/data/gas', (context) =>
    answer(context, 'gas', { ...need<Omit<Gas, 'history'>>('gas'), history: gasHistory(store) } satisfies Gas, 60),
  )

  app.get('/data/fuel/history', (context) => {
    const days = integer(context, 'days', 7, 1, 60)
    need('fuel')
    return answer(context, 'fuel', fuelHistory(store, days), 60)
  })

  const placeOf = (context: Context): Place => {
    const code = context.req.query('code') ?? ''
    if (!/^\d{5}$/.test(code)) throw new Problem(400, 'invalid_parameter', 'Gib eine Postleitzahl mit fünf Ziffern an.')
    const place = findPlaces(code, 1)[0]
    if (!place) throw new Problem(404, 'not_found', 'Diese Postleitzahl gibt es in Deutschland nicht.')
    return place
  }

  app.get('/data/stations', async (context) => {
    if (!hub.info('fuel').configured)
      throw new Problem(503, 'not_configured', 'Für Spritpreise ist auf diesem Server kein Schlüssel eingerichtet.')
    return answer(context, 'fuel', await search(placeOf(context), integer(context, 'radius', 5, 1, 15)), 60)
  })

  app.get('/data/forecast', async (context) => answer(context, 'weather', await forecast(placeOf(context)), 300))

  app.get('/data/places', (context) => {
    const query = context.req.query('q')?.trim() ?? ''
    const lat = Number(context.req.query('lat') ?? Number.NaN)
    const lng = Number(context.req.query('lng') ?? Number.NaN)
    const source = { name: 'GeoNames', url: 'https://www.geonames.org', license: 'CC BY 4.0' }
    if (Number.isFinite(lat) && Number.isFinite(lng)) {
      const place = nearestPlace(lat, lng)
      return send(context, { data: place ? [place] : [], updatedAt: null, stale: false, source }, 86_400)
    }
    if (query.length < 2 || query.length > 80) throw new Problem(400, 'invalid_parameter', 'Die Suche braucht mindestens zwei Zeichen.')
    return send(context, { data: findPlaces(query), updatedAt: null, stale: false, source }, 86_400)
  })

  app.get('/data/sources', (context) =>
    send(
      context,
      { data: hub.list(), updatedAt: Date.now(), stale: false, source: { name: 'Lage', url: '/quellen', license: 'Siehe Quellen' } },
      5,
    ),
  )

  app.get('/data/map', (context) => {
    const active = new Set(activeWarnings(hub).map((warning) => warning.id))
    const data: MapData = {
      missing: (['warnings', 'traffic', 'water', 'quakes', 'weather', 'air'] as const).filter((id) => hub.get(id) === null),
      warnings: [...(hub.get<WarningData>('warnings')?.shapes.values() ?? [])]
        .filter((shape) => active.has(shape.id))
        .sort((left, right) => left.severity - right.severity),
      quakes: hub.get<Quake[]>('quakes') ?? [],
      gauges: (hub.get<Gauge[]>('water') ?? []).filter((gauge) => gauge.state !== 'unknown' && gauge.state !== 'normal'),
      closures: (hub.get<TrafficItem[]>('traffic') ?? []).filter((item) => item.blocked).map((item) => ({ ...item, details: [] })),
      cities: hub.get<CityWeather[]>('weather') ?? [],
      air: (hub.get<Air>('air')?.stations ?? []).filter((station) => station.level >= 3),
    }
    return send(context, { data, updatedAt: null, stale: false, source: { name: 'Lage', url: '/quellen', license: 'Siehe Quellen' } }, 30)
  })

  for (const id of direct) app.get(`/data/${id}`, (context) => answer(context, id, need(id), 30))

  app.get('/data/stream', (context) => {
    const key = client(context)
    const open = streams.get(key) ?? 0
    if (open >= 10) throw new Problem(429, 'rate_limited', 'Höchstens zehn offene Verbindungen gleichzeitig.', 60)
    streams.set(key, open + 1)
    context.header('x-accel-buffering', 'no')
    return streamSSE(context, async (stream) => {
      const queue: SourceId[] = []
      let wake: () => void = () => undefined
      let closed = false
      const stop = hub.subscribe((id) => {
        queue.push(id)
        wake()
      })
      stream.onAbort(() => {
        closed = true
        wake()
      })
      try {
        await stream.writeSSE({ event: 'ready', data: JSON.stringify({ at: Date.now() }), retry: 5000 })
        while (!closed) {
          if (!queue.length) {
            await new Promise<void>((done) => {
              const timer = setTimeout(done, 25_000)
              wake = () => {
                clearTimeout(timer)
                done()
              }
            })
          }
          if (closed) break
          const sources = [...new Set(queue.splice(0))]
          await stream.writeSSE(
            sources.length ? { event: 'update', data: JSON.stringify({ sources, at: Date.now() }) } : { event: 'ping', data: '{}' },
          )
        }
      } finally {
        stop()
        const left = (streams.get(key) ?? 1) - 1
        if (left > 0) streams.set(key, left)
        else streams.delete(key)
      }
    })
  })

  app.all('/data/*', () => {
    throw new Problem(404, 'not_found', 'Diese Adresse gibt es nicht.')
  })

  app.use('/assets/*', async (context, next) => {
    await next()
    if (context.res.status === 200) context.header('cache-control', 'public, max-age=31536000, immutable')
  })
  if (existsSync(root)) app.use('*', serveStatic({ root }))
  app.get('*', async (context) => {
    if (/\.\w{2,5}$/.test(context.req.path)) return context.text('Nicht gefunden', 404)
    try {
      context.header('cache-control', 'no-cache')
      return context.html(await readFile(`${root}/index.html`, 'utf8'))
    } catch {
      return context.text('Die Oberfläche ist noch nicht gebaut. Führe „npm run build“ aus.', 503)
    }
  })

  return app
}
