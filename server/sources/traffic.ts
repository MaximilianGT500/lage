import type { Roadwork, TrafficItem } from '../../shared/types.ts'
import type { Source } from '../hub.ts'
import { loadJson, pool, UpstreamError } from '../http.ts'
import { fromBerlin, HOUR } from '../time.ts'

const BASE = 'https://verkehr.autobahn.de/o/autobahn'

interface Entry {
  identifier: string
  isBlocked?: string | boolean
  future?: boolean
  title?: string
  subtitle?: string
  startTimestamp?: string
  coordinate?: { lat: number | string; long: number | string }
  description?: string[]
  display_type?: string
}

const clean = (value = '') => value.replace(/\s+/g, ' ').trim()
const heading = (value?: string) => clean(value).replace(/\s*->\s*/, ' Richtung ')
const stretch = (value?: string) => {
  const text = clean(value).replace(/^A\d+\w?\s*\|\s*/, '')
  return text.split(' - ').length === 2 ? text.replace(' - ', ' bis ') : text
}

export function readItem(road: string, kind: TrafficItem['kind'], entry: Entry): TrafficItem | null {
  const lat = Number(entry.coordinate?.lat)
  const lng = Number(entry.coordinate?.long)
  if (entry.future || !Number.isFinite(lat) || !Number.isFinite(lng)) return null
  const title = stretch(entry.title)
  return {
    id: entry.identifier,
    road,
    kind,
    blocked: String(entry.isBlocked) === 'true',
    title: title || (kind === 'closure' ? 'Sperrung' : 'Verkehrsmeldung'),
    direction: heading(entry.subtitle),
    details: (entry.description ?? []).map(clean).filter((line) => line && !/konnte nicht ermittelt werden/i.test(line)),
    startsAt: entry.startTimestamp ? Date.parse(entry.startTimestamp) || null : null,
    lat,
    lng,
  }
}

const about = {
  name: 'Autobahn GmbH des Bundes',
  url: 'https://www.autobahn.de',
  license: 'Keine Angabe, Quelle nennen',
}

const listRoads = async () => [...new Set((await loadJson<{ roads: string[] }>(`${BASE}/`)).roads.map((road) => road.trim()))]
const roadNumber = (road: string) => Number.parseInt(road.slice(1), 10)
const amount = (text: string, pattern: RegExp) => {
  const found = pattern.exec(text)?.[1]
  return found ? Number(found.replace(',', '.')) : null
}

export function readRoadwork(road: string, entry: Entry): Roadwork | null {
  const lat = Number(entry.coordinate?.lat)
  const lng = Number(entry.coordinate?.long)
  if (entry.future || !Number.isFinite(lat) || !Number.isFinite(lng)) return null
  const text = (entry.description ?? []).map(clean).join('\n')
  const end = /^Ende: (\d{2})\.(\d{2})\.(\d{2})(?: um (\d{2}:\d{2}))?/m.exec(text)
  const last = [...text.matchAll(/(\d{2})\.(\d{2})\.(\d{2}) von \d{2}:\d{2} bis (\d{2}:\d{2})/g)].at(-1)
  const match = end ?? last
  return {
    id: entry.identifier.replace(/\.de\d+$/, ''),
    road,
    title: stretch(entry.title) || 'Baustelle',
    direction: heading(entry.subtitle),
    long: entry.display_type === 'ROADWORKS',
    endsAt: match ? fromBerlin(`20${match[3]}-${match[2]}-${match[1]} ${match[4] ?? '23:59'}`) || null : null,
    kilometers: amount(text, /Länge: ([\d.,]+) km/),
    speed: amount(text, /Max\. (\d+) km\/h/),
    width: amount(text, /Durchfahrts?breite: ([\d.,]+) ?m?/),
    lat,
    lng,
  }
}

export const roadworks: Source<Roadwork[]> = {
  id: 'roadworks',
  what: 'Laufende Baustellen auf Autobahnen',
  ...about,
  every: 2 * HOUR,
  async load() {
    const roads = await listRoads()
    const results = await pool(roads, 3, async (road) =>
      ((await loadJson<{ roadworks?: Entry[] }>(`${BASE}/${encodeURIComponent(road)}/services/roadworks`)).roadworks ?? [])
        .map((entry) => readRoadwork(road, entry))
        .filter((item): item is Roadwork => item !== null),
    )
    if (results.filter((result) => result.status === 'rejected').length > roads.length / 4)
      throw new UpstreamError('verkehr.autobahn.de liefert gerade nur einen Teil der Baustellen')
    const items = results.flatMap((result) => (result.status === 'fulfilled' ? result.value : []))
    return [...new Map(items.map((item) => [`${item.id}|${item.direction}`, item])).values()].sort(
      (left, right) =>
        roadNumber(left.road) - roadNumber(right.road) ||
        left.road.localeCompare(right.road) ||
        (right.kilometers ?? 0) - (left.kilometers ?? 0),
    )
  },
}

export const traffic: Source<TrafficItem[]> = {
  id: 'traffic',
  what: 'Sperrungen und Verkehrsmeldungen auf Autobahnen',
  ...about,
  every: 10 * 60_000,
  async load() {
    const jobs = (await listRoads()).flatMap((road) => (['closure', 'warning'] as const).map((kind) => ({ road, kind })))
    const results = await pool(jobs, 5, async ({ road, kind }) => {
      const answer = await loadJson<Partial<Record<'closure' | 'warning', Entry[]>>>(`${BASE}/${encodeURIComponent(road)}/services/${kind}`)
      return (answer[kind] ?? []).map((entry) => readItem(road, kind, entry)).filter((item): item is TrafficItem => item !== null)
    })
    if (results.filter((result) => result.status === 'rejected').length > jobs.length / 4)
      throw new UpstreamError('verkehr.autobahn.de liefert gerade nur einen Teil der Strecken')
    const items = results.flatMap((result) => (result.status === 'fulfilled' ? result.value : []))
    return [...new Map(items.map((item) => [item.id, item])).values()].sort(
      (left, right) =>
        Number(right.blocked) - Number(left.blocked) ||
        roadNumber(left.road) - roadNumber(right.road) ||
        (right.startsAt ?? 0) - (left.startsAt ?? 0),
    )
  },
}
