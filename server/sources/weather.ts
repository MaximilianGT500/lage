import type { Avalanches, CityWeather, Place, PlaceWeather, Sky, Uv, WeatherDay, WeatherHour, WeatherNow } from '../../shared/types.ts'
import type { Source } from '../hub.ts'
import { BusyError, loadJson, pool, UpstreamError } from '../http.ts'
import { addDays, berlin, HOUR, MINUTE } from '../time.ts'

const BASE = 'https://api.brightsky.dev'
const about = {
  url: 'https://www.dwd.de',
  license: 'Quelle nennen, Daten bearbeitet',
  licenseUrl: 'https://www.dwd.de/copyright',
}

const capitals: [string, string, number, number][] = [
  ['Berlin', 'BE', 52.52, 13.4],
  ['Bremen', 'HB', 53.08, 8.8],
  ['Dresden', 'SN', 51.05, 13.74],
  ['Düsseldorf', 'NW', 51.23, 6.78],
  ['Erfurt', 'TH', 50.98, 11.03],
  ['Hamburg', 'HH', 53.55, 9.99],
  ['Hannover', 'NI', 52.37, 9.73],
  ['Kiel', 'SH', 54.32, 10.14],
  ['Magdeburg', 'ST', 52.13, 11.63],
  ['Mainz', 'RP', 50, 8.27],
  ['München', 'BY', 48.14, 11.58],
  ['Potsdam', 'BB', 52.4, 13.06],
  ['Saarbrücken', 'SL', 49.23, 7],
  ['Schwerin', 'MV', 53.63, 11.41],
  ['Stuttgart', 'BW', 48.78, 9.18],
  ['Wiesbaden', 'HE', 50.08, 8.24],
]

type Value = number | null | undefined

interface Current {
  timestamp: string
  icon?: string | null
  temperature?: Value
  wind_speed_10?: Value
  wind_gust_speed_10?: Value
  precipitation_60?: Value
  relative_humidity?: Value
}

interface Hour {
  timestamp: string
  icon?: string | null
  temperature?: Value
  precipitation?: Value
  precipitation_probability?: Value
  wind_speed?: Value
  wind_gust_speed?: Value
  sunshine?: Value
}

const skies: Record<string, Sky> = {
  'clear-day': 'clear',
  'clear-night': 'clear',
  'partly-cloudy-day': 'partly',
  'partly-cloudy-night': 'partly',
  cloudy: 'cloudy',
  fog: 'fog',
  wind: 'wind',
  rain: 'rain',
  sleet: 'sleet',
  snow: 'snow',
  hail: 'hail',
  thunderstorm: 'thunder',
}

const skyOf = (icon: string | null | undefined): Sky => skies[icon ?? ''] ?? 'unknown'
const known = (value: Value) => (typeof value === 'number' ? value : null)

export const readNow = (weather: Current): WeatherNow => ({
  measuredAt: Date.parse(weather.timestamp),
  temperature: known(weather.temperature),
  sky: skyOf(weather.icon),
  night: Boolean(weather.icon?.endsWith('-night')),
  wind: known(weather.wind_speed_10),
  gust: known(weather.wind_gust_speed_10),
  rain: known(weather.precipitation_60),
  humidity: known(weather.relative_humidity),
})

const near = (lat: number, lng: number) => `lat=${lat}&lon=${lng}&tz=Europe/Berlin`

export const weather: Source<CityWeather[]> = {
  id: 'weather',
  name: 'Deutscher Wetterdienst, über Bright Sky',
  what: 'Messwerte und Vorhersage',
  ...about,
  every: 15 * MINUTE,
  async load() {
    const results = await pool(capitals, 4, async ([city, state, lat, lng]): Promise<CityWeather> => ({
      city,
      state,
      lat,
      lng,
      ...readNow((await loadJson<{ weather: Current }>(`${BASE}/current_weather?${near(lat, lng)}`)).weather),
    }))
    const cities = results.flatMap((result) => (result.status === 'fulfilled' ? [result.value] : []))
    const failed = results.find((result) => result.status === 'rejected')
    if (failed && !cities.length) throw failed.reason
    if (cities.length < capitals.length / 2) throw new UpstreamError('api.brightsky.dev liefert gerade nur einen Teil der Städte')
    return cities
  },
}

const rough: Sky[] = ['thunder', 'hail', 'snow', 'sleet', 'rain', 'fog', 'wind', 'cloudy', 'partly', 'clear']

function daySky(hours: WeatherHour[]): Sky {
  const counts = new Map<Sky, number>()
  for (const { sky } of hours) counts.set(sky, (counts.get(sky) ?? 0) + 1)
  const wet = rough.slice(0, 5).find((sky) => (counts.get(sky) ?? 0) >= (sky === 'rain' ? 3 : 2))
  if (wet) return wet
  return rough.slice(5).reduce<Sky>((best, sky) => ((counts.get(sky) ?? 0) > (counts.get(best) ?? 0) ? sky : best), 'unknown')
}

const most = (values: Value[]) => {
  const found = values.filter((value) => typeof value === 'number')
  return found.length ? Math.max(...found) : null
}
const least = (values: Value[]) => {
  const found = values.filter((value) => typeof value === 'number')
  return found.length ? Math.min(...found) : null
}
const sum = (values: Value[]) => values.reduce<number>((total, value) => total + (value ?? 0), 0)

export function readForecast(rows: Hour[], now = Date.now()): { hours: WeatherHour[]; days: WeatherDay[] } {
  const entries = rows.map((row) => {
    const at = Date.parse(row.timestamp)
    const hour: WeatherHour = {
      at,
      temperature: known(row.temperature),
      rain: known(row.precipitation),
      chance: known(row.precipitation_probability),
      wind: known(row.wind_speed),
      gust: known(row.wind_gust_speed),
      sky: skyOf(row.icon),
      night: Boolean(row.icon?.endsWith('-night')),
    }
    return { hour, sun: known(row.sunshine), clock: berlin(at), ends: berlin(at - HOUR).day }
  })
  const days = [...new Set(entries.map((entry) => entry.clock.day))].flatMap((day): WeatherDay[] => {
    const moments = entries.filter((entry) => entry.clock.day === day)
    const spans = entries.filter((entry) => entry.ends === day)
    if (moments.length < 12) return []
    const light = moments.filter(({ clock }) => clock.hour >= 7 && clock.hour <= 19)
    return [
      {
        day,
        low: least(moments.map(({ hour }) => hour.temperature)),
        high: most(moments.map(({ hour }) => hour.temperature)),
        rain: Math.round(sum(spans.map(({ hour }) => hour.rain)) * 10) / 10,
        chance: most(spans.map(({ hour }) => hour.chance)),
        gust: most(spans.map(({ hour }) => hour.gust)),
        sunHours: spans.some(({ sun }) => sun !== null) ? Math.round((sum(spans.map(({ sun }) => sun)) / 60) * 10) / 10 : null,
        sky: daySky(light.map(({ hour }) => hour)),
      },
    ]
  })
  return {
    hours: entries
      .map((entry) => entry.hour)
      .filter((hour) => hour.at > now - HOUR)
      .slice(0, 48),
    days,
  }
}

const FRESH = 30 * MINUTE
const USABLE = 6 * HOUR
const PER_MINUTE = 40

export function createForecast() {
  const kept = new Map<string, Omit<PlaceWeather, 'place'>>()
  const running = new Map<string, Promise<Omit<PlaceWeather, 'place'>>>()
  let calls: number[] = []

  async function ask(lat: number, lng: number) {
    const now = Date.now()
    calls = calls.filter((at) => now - at < MINUTE)
    if (calls.length >= PER_MINUTE) throw new BusyError(Math.ceil((calls[0]! + MINUTE - now) / 1000), 'Gerade fragen viele nach dem Wetter')
    calls.push(now)
    const today = berlin(now).day
    const [current, forecast] = await Promise.all([
      loadJson<{ weather: Current; sources?: { station_name?: string }[] }>(`${BASE}/current_weather?${near(lat, lng)}`).catch(() => null),
      loadJson<{ weather: Hour[] }>(`${BASE}/weather?${near(lat, lng)}&date=${today}&last_date=${addDays(today, 8)}`),
    ])
    return {
      station: current?.sources?.[0]?.station_name ?? null,
      now: current && readNow(current.weather),
      ...readForecast(forecast.weather, now),
      fetchedAt: now,
    }
  }

  return async function forecast(place: Place): Promise<PlaceWeather> {
    const lat = Math.round(place.lat * 20) / 20
    const lng = Math.round(place.lng * 20) / 20
    const key = `${lat},${lng}`
    const old = kept.get(key)
    if (old && Date.now() - old.fetchedAt < FRESH) return { place, ...old }
    const work =
      running.get(key) ??
      ask(lat, lng)
        .then((next) => {
          kept.delete(key)
          kept.set(key, next)
          for (const first of kept.keys()) {
            if (kept.size <= 300) break
            kept.delete(first)
          }
          return next
        })
        .finally(() => running.delete(key))
    running.set(key, work)
    try {
      return { place, ...(await work) }
    } catch (cause) {
      if (old && Date.now() - old.fetchedAt < USABLE) return { place, ...old }
      throw cause
    }
  }
}

interface UvAnswer {
  forecast_day: string
  content: { city: string; forecast: { today: number; tomorrow: number; dayafter_to: number } }[]
}

export const readUv = (answer: UvAnswer): Uv => ({
  day: answer.forecast_day,
  cities: answer.content
    .map(({ city, forecast }): Uv['cities'][number] => ({ city, values: [forecast.today, forecast.tomorrow, forecast.dayafter_to] }))
    .sort((left, right) => Math.max(...right.values) - Math.max(...left.values) || left.city.localeCompare(right.city, 'de')),
})

export const uv: Source<Uv> = {
  id: 'uv',
  name: 'Deutscher Wetterdienst, UV-Index',
  what: 'UV-Belastung in 38 Orten',
  ...about,
  every: 3 * HOUR,
  load: async () => readUv(await loadJson<UvAnswer>('https://opendata.dwd.de/climate_environment/health/alerts/uvi.json')),
}

const ranges: Record<string, string> = {
  'DE-BY-11': 'Allgäuer Vorberge',
  'DE-BY-12': 'Allgäuer Hauptkamm',
  'DE-BY-20': 'Ammergauer Alpen',
  'DE-BY-30': 'Werdenfelser Alpen',
  'DE-BY-41': 'Bayerische Voralpen West',
  'DE-BY-42': 'Bayerische Voralpen Mitte',
  'DE-BY-43': 'Bayerische Voralpen Ost',
  'DE-BY-51': 'Chiemgauer Alpen West',
  'DE-BY-52': 'Chiemgauer Alpen Ost',
  'DE-BY-60': 'Berchtesgadener Alpen',
}

export function readAvalanches({ maxDangerRatings: ratings }: { maxDangerRatings: Record<string, number> }, day: string): Avalanches {
  return {
    day,
    regions: Object.entries(ranges)
      .flatMap(([id, name]) =>
        ratings[id]
          ? [{ id, name, level: ratings[id], high: ratings[`${id}:high`] ?? ratings[id], low: ratings[`${id}:low`] ?? ratings[id] }]
          : [],
      )
      .sort((left, right) => right.level - left.level || left.name.localeCompare(right.name, 'de')),
  }
}

export const avalanches: Source<Avalanches> = {
  id: 'avalanches',
  name: 'Lawinenwarndienst Bayern',
  what: 'Lawinengefahr in den bayerischen Alpen, nur im Winter',
  url: 'https://lawinenwarndienst.bayern.de',
  license: 'Quelle nennen',
  every: HOUR,
  async load() {
    const { day } = berlin(Date.now())
    try {
      return readAvalanches(await loadJson(`https://static.avalanche.report/eaws_bulletins/${day}/${day}-DE-BY.ratings.json`), day)
    } catch (cause) {
      if (cause instanceof UpstreamError && cause.message.endsWith('404')) return { day, regions: [] }
      throw cause
    }
  },
}
