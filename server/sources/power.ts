import type { Frequency, Power, PowerHistory, PowerOutlook, PowerPoint, PricePoint } from '../../shared/types.ts'
import type { Source } from '../hub.ts'
import { loadJson, pool, UpstreamError } from '../http.ts'

const BASE = 'https://www.smard.de/app/chart_data'
const HOUR = 3_600_000
const QUARTER = 900_000
const LOAD = 410
const RESIDUAL = 4359
const PRICE = 4169

const kinds = [
  { id: 4067, key: 'wind_onshore', label: 'Wind an Land', renewable: true },
  { id: 1225, key: 'wind_offshore', label: 'Wind auf See', renewable: true },
  { id: 4068, key: 'solar', label: 'Photovoltaik', renewable: true },
  { id: 4066, key: 'biomass', label: 'Biomasse', renewable: true },
  { id: 1226, key: 'hydro', label: 'Wasserkraft', renewable: true },
  { id: 1228, key: 'other_renewable', label: 'Sonstige Erneuerbare', renewable: true },
  { id: 1223, key: 'lignite', label: 'Braunkohle', renewable: false },
  { id: 4069, key: 'hard_coal', label: 'Steinkohle', renewable: false },
  { id: 4071, key: 'gas', label: 'Erdgas', renewable: false },
  { id: 4070, key: 'pumped_storage', label: 'Pumpspeicher', renewable: false },
  { id: 1227, key: 'other_conventional', label: 'Sonstige Konventionelle', renewable: false },
] as const

type Row = [number, number | null]

export interface PowerData {
  now: Power
  history: PowerHistory
}

async function series(filter: number, resolution: 'quarterhour' | 'hour', region = 'DE') {
  const { timestamps } = await loadJson<{ timestamps: number[] }>(`${BASE}/${filter}/${region}/index_${resolution}.json`)
  const weeks = timestamps.slice(-2)
  if (!weeks.length) throw new UpstreamError('SMARD nennt keine Zeiträume')
  const parts = await Promise.all(
    weeks.map((week) => loadJson<{ series: Row[] }>(`${BASE}/${filter}/${region}/${filter}_${region}_${resolution}_${week}.json`)),
  )
  return new Map(parts.flatMap((part) => part.series).filter((row): row is [number, number] => row[1] !== null))
}

export function combine(
  load: Map<number, number>,
  residual: Map<number, number>,
  generation: Map<string, Map<number, number>>,
  prices: Map<number, number>,
  now = Date.now(),
): PowerData {
  const times = [...load.keys()].filter((at) => at <= now).sort((left, right) => left - right)
  const complete = times.findLast((at) => ['wind_onshore', 'solar', 'lignite'].every((key) => generation.get(key)?.has(at)))
  const latest = times.at(-1)
  if (latest === undefined) throw new UpstreamError('SMARD hat noch keine Netzlast für diese Woche')
  const measured = complete !== undefined && latest - complete <= 3 * HOUR ? complete : latest
  const megawatts = (value: number) => Math.round(value * 4)
  const week = times.filter((at) => at > measured - 7 * 24 * HOUR && at <= measured)
  const peak = week.reduce((best, at) => (load.get(at)! > load.get(best)! ? at : best), week[0]!)
  const mix = kinds
    .map(({ key, label, renewable }) => ({ key, label, renewable, megawatts: megawatts(generation.get(key)?.get(measured) ?? 0) }))
    .filter((entry) => entry.megawatts > 0)
    .sort((left, right) => right.megawatts - left.megawatts)
  const total = mix.reduce((sum, entry) => sum + entry.megawatts, 0)
  const green = mix.filter((entry) => entry.renewable).reduce((sum, entry) => sum + entry.megawatts, 0)
  const priceList = [...prices]
    .map(([at, euroPerMegawattHour]): PricePoint => ({ at, euroPerMegawattHour }))
    .sort((left, right) => left.at - right.at)
  const current = priceList.find((entry) => entry.at <= now && now < entry.at + HOUR) ?? null
  const ahead = priceList.filter((entry) => entry.at + HOUR > now)

  const hours = new Map<number, { load: number[]; green: number[] }>()
  for (const at of times.filter((entry) => entry > measured - 8 * 24 * HOUR)) {
    const hour = Math.floor(at / HOUR) * HOUR
    const slot = hours.get(hour) ?? { load: [], green: [] }
    slot.load.push(load.get(at)!)
    if (generation.get('wind_onshore')?.has(at))
      slot.green.push(kinds.filter((kind) => kind.renewable).reduce((sum, kind) => sum + (generation.get(kind.key)?.get(at) ?? 0), 0))
    hours.set(hour, slot)
  }
  const mean = (values: number[]) => (values.length ? megawatts(values.reduce((sum, value) => sum + value, 0) / values.length) : null)
  const loadPoints = [...hours].map(([at, slot]): PowerPoint => ({
    at,
    loadMegawatts: mean(slot.load),
    renewableMegawatts: mean(slot.green),
  }))

  return {
    now: {
      measuredAt: measured + QUARTER,
      loadMegawatts: megawatts(load.get(measured)!),
      residualMegawatts: residual.has(measured) ? megawatts(residual.get(measured)!) : null,
      weekPeakMegawatts: megawatts(load.get(peak)!),
      weekPeakAt: peak,
      utilization: load.get(measured)! / load.get(peak)!,
      generationMegawatts: total,
      renewableShare: total ? green / total : 0,
      mix,
      price: current,
      cheapestHour: ahead.length
        ? ahead.reduce((best, entry) => (entry.euroPerMegawattHour < best.euroPerMegawattHour ? entry : best))
        : null,
    },
    history: { load: loadPoints, prices: priceList.filter((entry) => entry.at > now - 8 * 24 * HOUR) },
  }
}

export const power: Source<PowerData> = {
  id: 'power',
  name: 'Bundesnetzagentur, SMARD.de',
  what: 'Netzlast, Erzeugung und Börsenpreis',
  url: 'https://www.smard.de',
  license: 'CC BY 4.0',
  licenseUrl: 'https://creativecommons.org/licenses/by/4.0/deed.de',
  every: 10 * 60_000,
  async load() {
    const load = await series(LOAD, 'quarterhour')
    const [residual, prices, ...generation] = await pool([RESIDUAL, PRICE, ...kinds.map((kind) => kind.id)], 4, (filter) =>
      series(filter, filter === PRICE ? 'hour' : 'quarterhour'),
    )
    const settled = (result: PromiseSettledResult<Map<number, number>> | undefined) =>
      result?.status === 'fulfilled' ? result.value : new Map<number, number>()
    if (generation.filter((result) => result.status === 'rejected').length > 3)
      throw new UpstreamError('SMARD liefert die Erzeugung gerade nur lückenhaft')
    return combine(load, settled(residual), new Map(kinds.map((kind, index) => [kind.key, settled(generation[index])])), settled(prices))
  },
}

const LOAD_FORECAST = 411
const GREEN_FORECAST = 5097

const zones = [
  { id: 'Amprion', name: 'Amprion, Westen und Südwesten' },
  { id: 'TenneT', name: 'TenneT, Norden bis Bayern' },
  { id: '50Hertz', name: '50Hertz, Osten und Hamburg' },
  { id: 'TransnetBW', name: 'TransnetBW, Baden-Württemberg' },
]

const neighbours = [
  { id: PRICE, country: 'Deutschland' },
  { id: 254, country: 'Frankreich' },
  { id: 4170, country: 'Österreich' },
  { id: 259, country: 'Schweiz' },
  { id: 256, country: 'Niederlande' },
  { id: 4996, country: 'Belgien' },
  { id: 252, country: 'Dänemark, Westen' },
  { id: 261, country: 'Tschechien' },
]

export interface OutlookData {
  load: Map<number, number>
  green: Map<number, number>
  zones: PowerOutlook['zones']
  prices: { country: string; values: Map<number, number> }[]
}

export function lookAhead({ load, green, zones: areas, prices }: OutlookData, now = Date.now()): PowerOutlook {
  const hour = Math.floor(now / HOUR) * HOUR
  const hours = [...load]
    .filter(([at]) => at >= hour)
    .sort(([left], [right]) => left - right)
    .slice(0, 48)
    .map(([at, value]): PowerPoint => ({
      at,
      loadMegawatts: Math.round(value),
      renewableMegawatts: green.has(at) ? Math.round(green.get(at)!) : null,
    }))
  const top = hours.reduce<PowerPoint | null>(
    (best, entry) => (best === null || entry.loadMegawatts! > best.loadMegawatts! ? entry : best),
    null,
  )
  return {
    hours,
    peak: top && { at: top.at, megawatts: top.loadMegawatts! },
    zones: areas,
    abroad: prices
      .flatMap(({ country, values }) => (values.has(hour) ? [{ country, euroPerMegawattHour: values.get(hour)! }] : []))
      .sort((left, right) => left.euroPerMegawattHour - right.euroPerMegawattHour),
  }
}

export const outlook: Source<OutlookData> = {
  id: 'outlook',
  name: 'Bundesnetzagentur, SMARD.de',
  what: 'Prognose, Regelzonen und Preise der Nachbarn',
  url: 'https://www.smard.de',
  license: 'CC BY 4.0',
  licenseUrl: 'https://creativecommons.org/licenses/by/4.0/deed.de',
  every: 30 * 60_000,
  async load() {
    const [load, green] = await Promise.all([
      series(LOAD_FORECAST, 'hour'),
      series(GREEN_FORECAST, 'hour').catch(() => new Map<number, number>()),
    ])
    const areas = await pool(zones, 2, async ({ id, name }) => {
      const values = await series(LOAD, 'quarterhour', id)
      const measured = Math.max(...values.keys())
      return { id, name, measuredAt: measured + QUARTER, megawatts: Math.round(values.get(measured)! * 4) }
    })
    const prices = await pool(neighbours, 2, async ({ id, country }) => ({ country, values: await series(id, 'hour') }))
    return {
      load,
      green,
      zones: areas
        .flatMap((result) => (result.status === 'fulfilled' && Number.isFinite(result.value.megawatts) ? [result.value] : []))
        .sort((left, right) => right.megawatts - left.megawatts),
      prices: prices.flatMap((result) => (result.status === 'fulfilled' ? [result.value] : [])),
    }
  },
}

interface EnergyCharts {
  data: { timestamp: string; values: Record<string, number | null> }[]
}

export function readFrequency({ data }: EnergyCharts): Frequency {
  const values = data.flatMap((row) => {
    const value = Object.values(row.values).find((entry) => typeof entry === 'number')
    return value === undefined || value === null || value < 45 || value > 55 ? [] : [{ at: Date.parse(row.timestamp), value }]
  })
  const last = values.slice(-10)
  if (!last.length) throw new UpstreamError('Energy-Charts hat gerade keine Netzfrequenz')
  const hertz = last.reduce((sum, entry) => sum + entry.value, 0) / last.length
  return { measuredAt: last.at(-1)!.at, hertz: Math.round(hertz * 1000) / 1000, deviationMillihertz: Math.round((hertz - 50) * 1000) }
}

export const frequency: Source<Frequency> = {
  id: 'frequency',
  name: 'Energy-Charts, Fraunhofer ISE',
  what: 'Netzfrequenz',
  url: 'https://www.energy-charts.info',
  license: 'CC BY 4.0',
  licenseUrl: 'https://creativecommons.org/licenses/by/4.0/deed.de',
  every: 60_000,
  async load() {
    const start = new Date(Date.now() - 15 * 60_000).toISOString()
    const end = new Date().toISOString()
    return readFrequency(
      await loadJson<EnergyCharts>(
        `https://api.energy-charts.info/v2/frequency?region=DE-Freiburg&start=${encodeURIComponent(start)}&end=${encodeURIComponent(end)}`,
      ),
    )
  },
}
