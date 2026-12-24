import type { Fuel, FuelPoint, FuelType, Place, Station, StationSearch } from '../../shared/types.ts'
import { config } from '../config.ts'
import { distance } from '../geo.ts'
import type { Source } from '../hub.ts'
import { BusyError, loadJson, UpstreamError } from '../http.ts'
import type { Store } from '../store.ts'
import { HOUR } from '../time.ts'

const FRESH = 5 * 60_000
const REACH = 25
export const fuelTypes: FuelType[] = ['e5', 'e10', 'diesel']
const names = { e5: 'E5', e10: 'E10', diesel: 'Diesel' } as const

interface StatsAnswer {
  E5?: { count: number; mean: number; median: number }
  E10?: { count: number; mean: number; median: number }
  Diesel?: { count: number; mean: number; median: number }
  timestamp?: string
  message?: string
}

interface ListAnswer {
  ok: boolean
  message?: string
  stations?: {
    id: string
    name: string
    brand: string | null
    street: string
    houseNumber: string | null
    place: string
    postCode: number
    lat: number
    lng: number
    isOpen: boolean
    e5: number | false | null
    e10: number | false | null
    diesel: number | false | null
  }[]
}

const tidy = (value: string) => {
  const text = value.trim().replace(/\s+/g, ' ')
  if (text !== text.toLocaleUpperCase('de') || text.length < 4) return text
  return text
    .toLocaleLowerCase('de')
    .replace(/(^|[\s.\-/(])(\p{L})/gu, (_, before: string, letter: string) => before + letter.toLocaleUpperCase('de'))
}

const brandNames: Record<string, string> = {
  ARAL: 'Aral',
  ESSO: 'Esso',
  SHELL: 'Shell',
  STAR: 'Star',
  AGIP: 'Agip',
  TOTAL: 'Total',
  TOTALENERGIES: 'TotalEnergies',
}
const brandOf = (value: string) => {
  const text = value.trim().replace(/\s+/g, ' ')
  return brandNames[text.toUpperCase()] ?? (text.length > 5 ? tidy(text) : text)
}

const price = (value: number | false | null | undefined) => (typeof value === 'number' && value > 0 ? value : null)

export function readStats(answer: StatsAnswer, store: Store, now = Date.now()): Fuel {
  const measuredAt = answer.timestamp ? Date.parse(answer.timestamp) || now : now
  const averages = fuelTypes.flatMap((type) => {
    const entry = answer[names[type]]
    if (!entry) return []
    store.add(`fuel.${type}`, Math.floor(measuredAt / 600_000) * 600_000, entry.mean)
    return [
      {
        type,
        mean: entry.mean,
        median: entry.median,
        stations: entry.count,
        dayAgo: store.near(`fuel.${type}`, measuredAt - 24 * HOUR, HOUR),
      },
    ]
  })
  if (!averages.length) throw new UpstreamError(answer.message ?? 'Tankerkönig liefert keine Durchschnittspreise')
  return { measuredAt, averages, cheapestHour: cheapestHour(store, now) }
}

const berlinHour = new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Berlin', hour: '2-digit', hourCycle: 'h23' })

export function cheapestHour(store: Store, now = Date.now()) {
  const samples = store.read('fuel.e10', now - 14 * 24 * HOUR)
  const days = new Map<number, typeof samples>()
  for (const sample of samples) {
    const day = Math.floor(sample.at / (24 * HOUR))
    days.set(day, [...(days.get(day) ?? []), sample])
  }
  const hours = Array.from({ length: 24 }, () => [] as number[])
  let complete = 0
  for (const day of days.values()) {
    if (new Set(day.map((sample) => berlinHour.format(sample.at))).size < 20) continue
    complete++
    const mean = day.reduce((sum, sample) => sum + sample.value, 0) / day.length
    for (const sample of day) hours[Number(berlinHour.format(sample.at))]!.push(sample.value - mean)
  }
  if (complete < 3) return null
  const means = hours.map((values) =>
    values.length ? values.reduce((sum, value) => sum + value, 0) / values.length : Number.POSITIVE_INFINITY,
  )
  return means.indexOf(Math.min(...means))
}

export function readStations(answer: ListAnswer): Omit<Station, 'distance'>[] {
  if (!answer.ok || !answer.stations) throw new UpstreamError(answer.message ?? 'Tankerkönig hat die Suche abgelehnt')
  return answer.stations.map((station) => ({
    id: station.id,
    name: tidy(station.name),
    brand: brandOf(station.brand ?? '') || tidy(station.name),
    street: `${tidy(station.street)} ${(station.houseNumber ?? '').trim()}`.trim(),
    place: tidy(station.place),
    postCode: String(station.postCode).padStart(5, '0'),
    lat: station.lat,
    lng: station.lng,
    open: station.isOpen,
    prices: { e5: price(station.e5), e10: price(station.e10), diesel: price(station.diesel) },
  }))
}

export const fuelSource = (store: Store, budget: Budget): Source<Fuel> => ({
  id: 'fuel',
  name: 'Tankerkönig, MTS-K',
  what: 'Spritpreise',
  url: 'https://creativecommons.tankerkoenig.de',
  license: 'CC BY 4.0',
  licenseUrl: 'https://creativecommons.org/licenses/by/4.0/deed.de',
  every: 10 * 60_000,
  configured: Boolean(config.tankerkoenigKey),
  async load() {
    budget.spend()
    return readStats(
      await loadJson<StatsAnswer>(
        `https://creativecommons.tankerkoenig.de/api/v4/stats?apikey=${encodeURIComponent(config.tankerkoenigKey)}`,
      ),
      store,
    )
  },
})

export function fuelHistory(store: Store, days: number, now = Date.now()): FuelPoint[] {
  const step = days <= 2 ? HOUR : days <= 7 ? 3 * HOUR : days <= 14 ? 6 * HOUR : 24 * HOUR
  const slots = new Map<number, Record<FuelType, number[]>>()
  for (const type of fuelTypes) {
    for (const sample of store.read(`fuel.${type}`, now - days * 24 * HOUR)) {
      const at = Math.floor(sample.at / step) * step
      const slot = slots.get(at) ?? { e5: [], e10: [], diesel: [] }
      slot[type].push(sample.value)
      slots.set(at, slot)
    }
  }
  const mean = (values: number[]) =>
    values.length ? Math.round((values.reduce((sum, value) => sum + value, 0) / values.length) * 1000) / 1000 : null
  return [...slots]
    .sort(([left], [right]) => left - right)
    .map(([at, slot]) => ({ at, e5: mean(slot.e5), e10: mean(slot.e10), diesel: mean(slot.diesel) }))
}

export interface Budget {
  spend(): void
  wait(): number
}

export function createBudget(gapSeconds: number): Budget {
  let last = 0
  return {
    spend: () => {
      last = Date.now()
    },
    wait: () => Math.max(0, Math.ceil((last + gapSeconds * 1000 - Date.now()) / 1000)),
  }
}

interface Region {
  at: number
  lat: number
  lng: number
  stations: Omit<Station, 'distance'>[]
}

export function createStationSearch(budget: Budget) {
  const regions: Region[] = []
  const running = new Map<string, Promise<Region>>()

  async function fetchRegion(place: Place) {
    const lat = Math.round(place.lat * 100) / 100
    const lng = Math.round(place.lng * 100) / 100
    const key = `${lat},${lng}`
    const open = running.get(key)
    if (open) return open
    const pause = budget.wait()
    if (pause) throw new BusyError(pause, 'Tankerkönig erlaubt nur eine Abfrage pro Minute')
    budget.spend()
    const work = loadJson<ListAnswer>(
      `https://creativecommons.tankerkoenig.de/json/list.php?lat=${lat}&lng=${lng}&rad=${REACH}&sort=dist&type=all&apikey=${encodeURIComponent(config.tankerkoenigKey)}`,
    )
      .then((answer): Region => ({ at: Date.now(), lat, lng, stations: readStations(answer) }))
      .then((region) => {
        regions.unshift(region)
        regions.splice(200)
        return region
      })
      .finally(() => running.delete(key))
    running.set(key, work)
    return work
  }

  return async function search(place: Place, radius: number): Promise<StationSearch> {
    const reach = Math.min(Math.max(1, radius), 15)
    const known = regions
      .filter((region) => distance(place.lat, place.lng, region.lat, region.lng) + reach <= REACH)
      .sort((left, right) => right.at - left.at)[0]
    let region = known
    if (!region || Date.now() - region.at > FRESH) {
      try {
        region = await fetchRegion(place)
      } catch (cause) {
        if (!known || Date.now() - known.at > 60 * 60_000) throw cause
        region = known
      }
    }
    const stations = region.stations
      .map((station): Station => ({ ...station, distance: Math.round(distance(place.lat, place.lng, station.lat, station.lng) * 10) / 10 }))
      .filter((station) => station.distance <= reach)
      .sort((left, right) => left.distance - right.distance)
    return { place, radius: reach, fetchedAt: region.at, stations }
  }
}
