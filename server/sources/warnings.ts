import type { Sector, Severity, Warning, WarningKind, WarningShape } from '../../shared/types.ts'
import { middle, stateCodes, statesOf, thin } from '../geo.ts'
import type { Source } from '../hub.ts'
import { loadJson, pool, UpstreamError } from '../http.ts'

const BASE = 'https://warnung.bund.de/api31'
const feeds: [string, WarningKind][] = [
  ['mowas', 'civil'],
  ['katwarn', 'civil'],
  ['biwapp', 'civil'],
  ['dwd', 'weather'],
  ['lhp', 'flood'],
  ['police', 'police'],
]

interface MapEntry {
  id: string
  version: number
  startDate: string
  expiresDate?: string
  severity: string
  type: string
  i18nTitle?: { de?: string }
}

interface Detail {
  info?: {
    language?: string
    headline?: string
    description?: string
    instruction?: string
    senderName?: string
    onset?: string
    parameter?: { valueName: string; value: string }[]
    area?: { areaDesc?: string }[]
  }[]
}

type Position = [number, number]

interface Shape {
  features?: { geometry?: { type: string; coordinates: unknown } | null }[]
}

export interface WarningData {
  warnings: Warning[]
  shapes: Map<string, WarningShape>
  versions: Map<string, string>
}

const severities: Record<string, Severity> = { Minor: 1, Moderate: 2, Severe: 3, Extreme: 4 }

const adjectives =
  /^(schwere[nrms]?|starke[nrms]?|heftige[nrms]?|extreme?[nrms]?|ergiebige[nrms]?|strenge[nrms]?|leichte[nrms]?|mäßige[nrms]?|orkanartige[nrms]?|markante[nrms]?|überfrierende[nrms]?|gefrierende[nrms]?|hohe[nrms]?|große[nrms]?|verbreitete[nrms]?|anhaltende[nrms]?|vor|und|mit|oder|durch|bei|in|lagen)$/

export function readableTitle(headline: string, kind: WarningKind) {
  if (kind !== 'weather') return headline.trim()
  const match = /^Amtliche\s+(?:(EXTREME)\s+)?(UNWETTERWARNUNG|WARNUNG)\s+vor\s+(.+)$/i.exec(headline.trim())
  if (!match) return headline.trim()
  const subject = match[3]!
    .toLocaleLowerCase('de')
    .split(/\s+/)
    .map((word) => (adjectives.test(word) ? word : word.replace(/^\p{L}/u, (letter) => letter.toLocaleUpperCase('de'))))
    .join(' ')
  return `${match[1] ? 'Extreme Unwetterwarnung' : /^unwetter/i.test(match[2]!) ? 'Unwetterwarnung' : 'Warnung'} vor ${subject}`
}

const sectors: [Sector, RegExp][] = [
  ['power', /stromausfall|stromversorgung|netzausfall|blackout/i],
  ['water', /trinkwasser|wasserversorgung|wasserrohrbruch|abkoch|leitungswasser/i],
  ['telecom', /notruf|telefon|mobilfunk|festnetz|\b11[02]\b|internetausfall|telekommunikation/i],
  ['heat', /gasversorgung|gasausfall|gasleitung|gasaustritt|fernwärme|heizungsausfall/i],
  ['health', /krankenhaus|klinik|rettungsdienst/i],
]

export const sectorOf = (headline: string, description = ''): Sector | null =>
  sectors.find(([, pattern]) => pattern.test(headline))?.[0] ??
  sectors.slice(0, 1).find(([, pattern]) => pattern.test(description))?.[0] ??
  null

const entities: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' }

export const plainText = (value: string | undefined) => {
  if (!value) return null
  const text = value
    .replace(/<br\s*\/?>|<\/p>|<\/li>/gi, '\n')
    .replace(/<[^>]*>/g, '')
    .replace(/&(#x?[0-9a-f]+|\w+);/gi, (whole, name: string) => {
      if (!name.startsWith('#')) return entities[name.toLowerCase()] ?? whole
      const code = name[1]?.toLowerCase() === 'x' ? Number.parseInt(name.slice(2), 16) : Number.parseInt(name.slice(1), 10)
      return code > 31 && code < 0x110000 ? String.fromCodePoint(code) : ''
    })
    .replace(/[ \t]+/g, ' ')
    .replace(/ ?\n ?/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
  return text || null
}

function outerRings({ features = [] }: Shape): Position[][] {
  return features
    .flatMap(({ geometry }) => {
      if (geometry?.type === 'Polygon') return [(geometry.coordinates as Position[][])[0] ?? []]
      if (geometry?.type === 'MultiPolygon') return (geometry.coordinates as Position[][][]).map((polygon) => polygon[0] ?? [])
      return []
    })
    .filter((ring) => ring.length > 3)
}

const stateFromId = (id: string) => {
  const code = /^(?:mow\.DE-|lhp\.LHP\.)([A-Z]{2})\b/.exec(id)?.[1]
  return code && stateCodes.has(code) ? code : null
}

export function readWarning(
  entry: MapEntry,
  kind: WarningKind,
  detail: Detail | null,
  shape: Shape | null,
): { warning: Warning; shape: WarningShape | null } {
  const german = detail?.info?.filter((item) => /^de(?!-ls)/i.test(item.language ?? '')) ?? []
  const info = german[0] ?? detail?.info?.[0]
  const headline = (info?.headline ?? entry.i18nTitle?.de ?? 'Warnung ohne Titel').trim()
  const rings = shape ? outerRings(shape) : []
  const found = statesOf(rings)
  const fallback = stateFromId(entry.id)
  const areas = [...new Set((info?.area ?? []).map((area) => area.areaDesc?.trim()).filter((area): area is string => Boolean(area)))]
  const description = plainText(info?.description)
  const severity = severities[entry.severity] ?? 1
  const allClear = entry.type === 'Cancel' || /^\s*entwarnung/i.test(headline)
  return {
    warning: {
      id: entry.id,
      title: readableTitle(headline, kind),
      headline,
      kind,
      severity,
      sector: sectorOf(headline, kind === 'civil' ? (description ?? '') : ''),
      allClear,
      startsAt: Date.parse(info?.onset ?? '') || Date.parse(entry.startDate),
      endsAt: entry.expiresDate ? Date.parse(entry.expiresDate) || null : null,
      sender: info?.parameter?.find((item) => item.valueName === 'sender_langname')?.value.trim() || info?.senderName?.trim() || null,
      area: areas.join(', ') || null,
      description,
      instruction: plainText(info?.instruction),
      states: found.length ? found : fallback ? [fallback] : [],
      center: middle(rings),
    },
    shape:
      rings.length && !allClear
        ? {
            id: entry.id,
            severity,
            rings: rings
              .toSorted((left, right) => right.length - left.length)
              .slice(0, 12)
              .map((ring) => thin(ring)),
          }
        : null,
  }
}

export const warnings: Source<WarningData> = {
  id: 'warnings',
  name: 'Warnung des Bundes, BBK',
  what: 'Warnungen von Katastrophenschutz, DWD, Hochwasserzentralen und Polizei',
  url: 'https://warnung.bund.de',
  license: 'Amtliche Warnungen, Quelle nennen',
  every: 60_000,
  async load(previous) {
    const lists = await pool(feeds, 3, async ([feed, kind]) =>
      (await loadJson<MapEntry[]>(`${BASE}/${feed}/mapData.json`)).map((entry) => ({ entry, kind })),
    )
    const failed = lists.filter((list) => list.status === 'rejected')
    if (failed.length)
      throw failed.length === lists.length ? failed[0]!.reason : new UpstreamError('warnung.bund.de liefert nicht alle Warnlisten')
    const entries = lists.flatMap((list) => (list.status === 'fulfilled' ? list.value : []))
    const next: WarningData = { warnings: [], shapes: new Map(), versions: new Map() }
    const known = new Map(previous?.warnings.map((warning) => [warning.id, warning]))
    const read = await pool(entries, 5, async ({ entry, kind }) => {
      const version = `${entry.version}|${entry.startDate}|${entry.expiresDate ?? ''}|${entry.type}|${entry.severity}`
      const old = known.get(entry.id)
      if (old && previous?.versions.get(entry.id) === version)
        return { warning: old, shape: previous.shapes.get(entry.id) ?? null, version }
      const address = `${BASE}/warnings/${encodeURIComponent(entry.id)}`
      const [detail, shape] = await Promise.allSettled([loadJson<Detail>(`${address}.json`), loadJson<Shape>(`${address}.geojson`)])
      const complete = detail.status === 'fulfilled' && shape.status === 'fulfilled'
      return {
        ...readWarning(entry, kind, detail.status === 'fulfilled' ? detail.value : null, shape.status === 'fulfilled' ? shape.value : null),
        version: complete ? version : '',
      }
    })
    for (const result of read) {
      if (result.status === 'rejected') continue
      const { warning, shape, version } = result.value
      if (warning.endsAt !== null && warning.endsAt < Date.now()) continue
      next.warnings.push(warning)
      next.versions.set(warning.id, version)
      if (shape) next.shapes.set(warning.id, shape)
    }
    next.warnings.sort(
      (left, right) => Number(left.allClear) - Number(right.allClear) || right.severity - left.severity || right.startsAt - left.startsAt,
    )
    return next
  },
}
