import type { Air, AirLevel, AirStation, Pollen, PollenKind, PollenRegion, Pollutant } from '../../shared/types.ts'
import { stateAt, stateCodes } from '../geo.ts'
import type { Source } from '../hub.ts'
import { loadJson, UpstreamError } from '../http.ts'
import { DAY, HOUR } from '../time.ts'

const BASE = 'https://luftdaten.umweltbundesamt.de/api/air-data/v3'
const CENTRAL = HOUR

const pollutants: Record<number, Pollutant> = { 1: 'pm10', 3: 'o3', 5: 'no2', 9: 'pm25' }

export interface StationInfo {
  name: string
  city: string
  state: string | null
  kind: string
  lat: number
  lng: number
}

interface StationsAnswer {
  indices: string[]
  data: Record<string, (string | number | null)[]>
}

export function readStationInfo({ indices, data }: StationsAnswer) {
  const at = (name: string) => indices.indexOf(name)
  const column = {
    name: at('station name'),
    city: at('station city'),
    until: at('station active to'),
    lng: at('station longitude'),
    lat: at('station latitude'),
    network: at('network code'),
    kind: at('station type name'),
  }
  if (Object.values(column).some((index) => index < 0)) throw new UpstreamError('Das Umweltbundesamt hat seine Stationsliste umgebaut')
  const found = new Map<string, StationInfo>()
  for (const [id, row] of Object.entries(data)) {
    const lat = Number(row[column.lat])
    const lng = Number(row[column.lng])
    if (row[column.until] || !lat || !lng) continue
    const network = String(row[column.network] ?? '')
    found.set(id, {
      name: String(row[column.name] ?? ''),
      city: String(row[column.city] ?? ''),
      state: stateCodes.has(network) ? network : stateAt(lng, lat),
      kind: String(row[column.kind] ?? ''),
      lat,
      lng,
    })
  }
  return found
}

type Reading = [string, number, number, ...[number, number, number, string][]]

export interface QualityAnswer {
  data: Record<string, Record<string, Reading>>
}

const middle = (values: number[]) => {
  if (!values.length) return null
  const sorted = values.toSorted((left, right) => left - right)
  return sorted[Math.floor(sorted.length / 2)]!
}

const local = (at: number) => new Date(at + CENTRAL).toISOString().slice(0, 16).replace('T', ' ')
const instant = (text: string) => Date.parse(`${text.replace(' ', 'T')}+01:00`)

export function readAir({ data }: QualityAnswer, info: Map<string, StationInfo>): Air {
  const stations = Object.entries(data).flatMap(([id, hours]): AirStation[] => {
    const about = info.get(id)
    const last = Object.keys(hours).sort().at(-1)
    const reading = last === undefined ? undefined : hours[last]
    if (!about || !reading) return []
    const [until, level, , ...parts] = reading
    if (!Number.isInteger(level) || level < 0 || level > 4) return []
    const values: AirStation['values'] = { pm10: null, pm25: null, no2: null, o3: null }
    for (const [component, value] of parts) {
      const key = pollutants[component]
      if (key && typeof value === 'number') values[key] = value
    }
    return [{ id, ...about, level: level as AirLevel, values, measuredAt: instant(until) }]
  })
  if (!stations.length) throw new UpstreamError('Das Umweltbundesamt hat für diese Stunde noch keine Werte')
  const levels: Air['levels'] = [0, 0, 0, 0, 0]
  for (const station of stations) levels[station.level]++
  const typical = (key: Pollutant) => middle(stations.flatMap((station) => station.values[key] ?? []))
  return {
    measuredAt: Math.max(...stations.map((station) => station.measuredAt)),
    levels,
    medians: { pm10: typical('pm10'), pm25: typical('pm25'), no2: typical('no2'), o3: typical('o3') },
    stations: stations.sort(
      (left, right) =>
        right.level - left.level || (right.values.pm25 ?? 0) - (left.values.pm25 ?? 0) || left.name.localeCompare(right.name, 'de'),
    ),
  }
}

export function qualityAddress(now = Date.now()) {
  const slot = (at: number) => {
    const [day = '', time = ''] = local(at).split(' ')
    const hour = Number(time.slice(0, 2))
    return hour ? { day, hour } : { day: local(at - HOUR).slice(0, 10), hour: 24 }
  }
  const from = slot(now - 3 * HOUR)
  const to = slot(now)
  return `${BASE}/airquality/json?date_from=${from.day}&date_to=${to.day}&time_from=${from.hour}&time_to=${to.hour}&lang=de`
}

let known: { at: number; info: Map<string, StationInfo> } | null = null

export const air: Source<Air> = {
  id: 'air',
  name: 'Umweltbundesamt mit Daten der Messnetze der Länder und des Bundes',
  what: 'Luftqualität an rund 400 Messstellen, mit Daten der Länder',
  url: 'https://www.umweltbundesamt.de/daten/luft/luftdaten',
  license: 'Quelle nennen, Daten bearbeitet',
  licenseUrl: 'https://www.umweltbundesamt.de/datenschutz-haftung-urheberrecht',
  every: 30 * 60_000,
  async load() {
    if (!known || Date.now() - known.at > DAY)
      known = {
        at: Date.now(),
        info: readStationInfo(await loadJson<StationsAnswer>(`${BASE}/stations/json?lang=de`, { timeout: 40_000 })),
      }
    return readAir(await loadJson<QualityAnswer>(qualityAddress(), { timeout: 40_000 }), known.info)
  },
}

const plants: Record<string, PollenKind> = {
  Hasel: 'hazel',
  Erle: 'alder',
  Esche: 'ash',
  Birke: 'birch',
  Graeser: 'grasses',
  Roggen: 'rye',
  Beifuss: 'mugwort',
  Ambrosia: 'ambrosia',
}
const lands: Record<number, string[]> = {
  10: ['SH', 'HH'],
  20: ['MV'],
  30: ['NI', 'HB'],
  40: ['NW'],
  50: ['BB', 'BE'],
  60: ['ST'],
  70: ['TH'],
  80: ['SN'],
  90: ['HE'],
  100: ['RP', 'SL'],
  110: ['BW'],
  120: ['BY'],
}

interface PollenAnswer {
  last_update: string
  content: {
    region_id: number
    region_name: string
    partregion_id: number
    partregion_name: string
    Pollen: Record<string, { today: string; tomorrow: string; dayafter_to: string }>
  }[]
}

export function pollenLevel(text: string) {
  const parts = text.split('-').map(Number)
  if (!text || text.startsWith('-') || parts.some((part) => !Number.isFinite(part))) return null
  return parts.reduce((sum, part) => sum + part, 0) / parts.length
}

const spaced = (name: string) =>
  name
    .replace(/\s*u\.\s*/g, ' und ')
    .replace(/\s+/g, ' ')
    .trim()

export function readPollen(answer: PollenAnswer): Pollen {
  return {
    day: answer.last_update.slice(0, 10),
    regions: answer.content
      .map((entry): PollenRegion => ({
        id: `${entry.region_id}-${entry.partregion_id}`,
        name: spaced(entry.partregion_id === -1 ? entry.region_name : entry.partregion_name),
        states: lands[entry.region_id] ?? [],
        values: Object.fromEntries(
          Object.entries(plants).map(([plant, key]) => {
            const days = entry.Pollen[plant]
            return [key, days ? [pollenLevel(days.today), pollenLevel(days.tomorrow), pollenLevel(days.dayafter_to)] : [null, null, null]]
          }),
        ) as PollenRegion['values'],
      }))
      .sort((left, right) => left.name.localeCompare(right.name, 'de')),
  }
}

export const pollen: Source<Pollen> = {
  id: 'pollen',
  name: 'Deutscher Wetterdienst, Pollenflug',
  what: 'Pollenflug für acht Pflanzen in 27 Gebieten',
  url: 'https://www.dwd.de/pollenflug',
  license: 'Quelle nennen, Daten bearbeitet',
  licenseUrl: 'https://www.dwd.de/copyright',
  every: 2 * HOUR,
  load: async () => readPollen(await loadJson<PollenAnswer>('https://opendata.dwd.de/climate_environment/health/alerts/s31fg.json')),
}
