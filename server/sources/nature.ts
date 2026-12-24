import type { Gauge, Quake, Radiation, RadiationStation, SpaceWeather, WaterState } from '../../shared/types.ts'
import { stateNames } from '../../shared/states.ts'
import { stateAt } from '../geo.ts'
import type { Source } from '../hub.ts'
import { load, loadJson, UpstreamError } from '../http.ts'
import type { Store } from '../store.ts'
import { DAY, HOUR } from '../time.ts'

interface StationAnswer {
  uuid: string
  shortname: string
  longname: string
  longitude?: number
  latitude?: number
  water: { longname: string }
  timeseries: {
    shortname: string
    unit: string
    currentMeasurement?: { timestamp: string; value: number; stateMnwMhw?: string; stateNswHsw?: string }
  }[]
}

const words = (value: string) =>
  value
    .toLocaleLowerCase('de')
    .replace(/(^|[\s\-/(.])(\p{L})/gu, (_, before: string, letter: string) => before + letter.toLocaleUpperCase('de'))
    .replace(/\b(Am|An Der|Bei|Ob|Der|Im)\b/g, (word) => word.toLocaleLowerCase('de'))
    .replace(/\b(Up|Op|Uw|Ow|Ap)\b/g, (word) => word.toUpperCase())

const levels: Record<string, WaterState> = { low: 'low', normal: 'normal', high: 'high' }

export function readGauges(stations: StationAnswer[], now = Date.now()): Gauge[] {
  return stations.flatMap((station) => {
    const series = station.timeseries.find((entry) => entry.shortname === 'W')
    const current = series?.currentMeasurement
    if (!series || !current || station.latitude === undefined || station.longitude === undefined) return []
    const measuredAt = Date.parse(current.timestamp)
    if (now - measuredAt > 6 * 3_600_000) return []
    const state: WaterState = current.stateNswHsw === 'high' ? 'extreme' : (levels[current.stateMnwMhw ?? ''] ?? 'unknown')
    return [
      {
        id: station.uuid,
        name: words(station.longname),
        water: words(station.water.longname),
        value: Math.round(current.value * 10) / 10,
        unit: series.unit,
        measuredAt,
        change: null,
        state,
        lat: station.latitude,
        lng: station.longitude,
      },
    ]
  })
}

export function rememberGauges(gauges: Gauge[], store: Store): Gauge[] {
  store.addAll(gauges.map((gauge) => ({ series: `water.${gauge.id}`, at: gauge.measuredAt, value: gauge.value })))
  return gauges.map((gauge) => {
    const before = store.near(`water.${gauge.id}`, gauge.measuredAt - DAY, HOUR)
    return before === null ? gauge : { ...gauge, change: Math.round((gauge.value - before) * 10) / 10 }
  })
}

export const waterSource = (store: Store): Source<Gauge[]> => ({
  id: 'water',
  name: 'Pegelonline, WSV',
  what: 'Wasserstände an Bundeswasserstraßen',
  url: 'https://www.pegelonline.wsv.de',
  license: 'Datenlizenz Deutschland Zero 2.0',
  licenseUrl: 'https://www.govdata.de/dl-de/zero-2-0',
  every: 10 * 60_000,
  load: async () =>
    rememberGauges(
      readGauges(
        await loadJson<StationAnswer[]>(
          'https://www.pegelonline.wsv.de/webservices/rest-api/v2/stations.json?includeTimeseries=true&includeCurrentMeasurement=true&timeseries=W',
          { timeout: 40_000 },
        ),
      ),
      store,
    ),
})

interface RadiationAnswer {
  features: {
    geometry: { coordinates: [number, number] } | null
    properties: { kenn: string; name: string; site_status: number; end_measure: string | null; value: number | null }
  }[]
}

const RAISED = 0.3

export function readRadiation({ features }: RadiationAnswer): Radiation {
  const stations = features.flatMap(({ geometry, properties }): RadiationStation[] =>
    geometry && properties.value !== null && properties.end_measure && properties.site_status === 1
      ? [
          {
            id: properties.kenn,
            name: properties.name,
            value: properties.value,
            measuredAt: Date.parse(properties.end_measure),
            lat: geometry.coordinates[1],
            lng: geometry.coordinates[0],
          },
        ]
      : [],
  )
  if (!stations.length) throw new UpstreamError('Das BfS liefert gerade keine Messwerte')
  const sorted = stations.toSorted((left, right) => right.value - left.value)
  return {
    measuredAt: Math.max(...stations.map((station) => station.measuredAt)),
    unit: 'µSv/h',
    median: sorted[Math.floor(sorted.length / 2)]!.value,
    stations: features.length,
    active: stations.length,
    raised: sorted.filter((station) => station.value >= RAISED),
    highest: sorted.slice(0, 10),
  }
}

export const radiation: Source<Radiation> = {
  id: 'radiation',
  name: 'Bundesamt für Strahlenschutz',
  what: 'Ortsdosisleistung an rund 1.700 Messstellen',
  url: 'https://odlinfo.bfs.de',
  license: 'Datenlizenz Deutschland Namensnennung 2.0',
  licenseUrl: 'https://www.govdata.de/dl-de/by-2-0',
  every: 20 * 60_000,
  load: async () =>
    readRadiation(
      await loadJson<RadiationAnswer>(
        'https://www.imis.bfs.de/ogc/opendata/ows?service=WFS&version=1.1.0&request=GetFeature&typeName=opendata:odlinfo_odl_1h_latest&outputFormat=application/json',
        { timeout: 40_000 },
      ),
    ),
}

const germanRegions: Record<string, string> = {
  Germany: 'Deutschland',
  France: 'Frankreich',
  Austria: 'Österreich',
  Switzerland: 'Schweiz',
  Belgium: 'Belgien',
  Netherlands: 'Niederlande',
  Poland: 'Polen',
  'Czech Republic': 'Tschechien',
  Luxembourg: 'Luxemburg',
  Denmark: 'Dänemark',
  'Vogtland (German-Czech Border Region)': 'Vogtland',
}

export function readQuakes(body: string, nameOf: (lng: number, lat: number) => string | null = stateAt): Quake[] {
  return body
    .split('\n')
    .filter((line) => line.trim() && !line.startsWith('#'))
    .flatMap((line) => {
      const cells = line.split('|')
      const [id, time, lat, lng, depth] = cells
      const magnitude = Number(cells[10])
      if (!id || !time || !Number.isFinite(magnitude) || (cells[13] ?? 'earthquake').trim() !== 'earthquake') return []
      const region = (cells[12] ?? '').trim()
      const state = nameOf(Number(lng), Number(lat))
      return [
        {
          id,
          at: Date.parse(`${time}Z`),
          magnitude: Math.round(magnitude * 10) / 10,
          depth: Math.round(Number(depth)),
          place: region === 'Germany' && state ? (stateNames[state] ?? state) : (germanRegions[region] ?? region),
          lat: Number(lat),
          lng: Number(lng),
        },
      ]
    })
}

export const quakes: Source<Quake[]> = {
  id: 'quakes',
  name: 'GEOFON, GFZ Potsdam',
  what: 'Erdbeben in Deutschland und an den Grenzen',
  url: 'https://geofon.gfz.de',
  license: 'CC BY 4.0',
  licenseUrl: 'https://creativecommons.org/licenses/by/4.0/deed.de',
  every: 5 * 60_000,
  async load() {
    const start = new Date(Date.now() - 30 * 86_400_000).toISOString().slice(0, 19)
    return readQuakes(
      await load(
        `https://geofon.gfz.de/fdsnws/event/1/query?format=text&minlat=47&maxlat=55.2&minlon=5.5&maxlon=15.5&start=${start}&limit=100&orderby=time&nodata=404`,
      ).catch((cause: unknown) => {
        if (cause instanceof UpstreamError && cause.message.endsWith('404')) return ''
        throw cause
      }),
    )
  },
}

interface KpAnswer {
  datetime: string[]
  Kp: (number | null)[]
}

export function readSpace({ datetime, Kp }: KpAnswer): SpaceWeather {
  const points = datetime.flatMap((time, index) =>
    typeof Kp[index] === 'number' ? [{ at: Date.parse(time), kp: Math.round(Kp[index] * 10) / 10 }] : [],
  )
  const last = points.at(-1)
  if (!last) throw new UpstreamError('Das GFZ hat gerade keinen Kp-Index')
  return {
    measuredAt: last.at,
    kp: last.kp,
    highest: Math.max(...points.filter((point) => point.at > last.at - DAY).map((point) => point.kp)),
    points: points.slice(-56),
  }
}

export const space: Source<SpaceWeather> = {
  id: 'space',
  name: 'GFZ Potsdam, Kp-Index',
  what: 'Stärke von Sonnenstürmen am Erdmagnetfeld',
  url: 'https://kp.gfz.de',
  license: 'CC BY 4.0',
  licenseUrl: 'https://creativecommons.org/licenses/by/4.0/deed.de',
  every: 15 * 60_000,
  async load() {
    const time = (at: number) => `${new Date(at).toISOString().slice(0, 19)}Z`
    return readSpace(
      await loadJson<KpAnswer>(`https://kp.gfz.de/app/json/?start=${time(Date.now() - 7 * DAY)}&end=${time(Date.now())}&index=Kp`),
    )
  },
}
