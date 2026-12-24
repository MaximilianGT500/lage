import type { Economy } from '../../shared/types.ts'
import type { Source } from '../hub.ts'
import { loadJson, UpstreamError } from '../http.ts'
import { HOUR } from '../time.ts'

const BASE = 'https://ec.europa.eu/eurostat/api/dissemination/statistics/1.0/data'

export interface Statistic {
  value: Record<string, number>
  id: string[]
  size: number[]
  dimension: Record<string, { category: { index: Record<string, number>; label: Record<string, string> } }>
}

export function readStatistic({ value, id, size, dimension }: Statistic, by?: string) {
  const strides = size.map((_, index) => size.slice(index + 1).reduce((product, length) => product * length, 1))
  const keys = (name: string) => Object.entries(dimension[name]?.category.index ?? {}).sort(([, left], [, right]) => left - right)
  const times = keys('time')
  const groups: [string, number][] = by ? keys(by) : [['', 0]]
  const place = by ? strides[id.indexOf(by)]! : 0
  const step = strides[id.indexOf('time')]!
  return groups.map(([key, group]) => ({
    key,
    label: by ? (dimension[by]?.category.label[key] ?? key) : '',
    points: times.flatMap(([time, index]) => {
      const found = value[String(group * place + index * step)]
      return typeof found === 'number' ? [{ time, value: found }] : []
    }),
  }))
}

const names: Record<string, string> = {
  CP01: 'Lebensmittel und alkoholfreie Getränke',
  CP03: 'Kleidung und Schuhe',
  CP041: 'Wohnungsmieten',
  CP0451: 'Strom',
  CP0452: 'Gas',
  CP0722: 'Kraftstoffe',
  CP08: 'Internet, Telefon und Geräte',
  CP111: 'Essen gehen',
  SERV: 'Dienstleistungen',
}

const currencyNames: Record<string, string> = {
  USD: 'US-Dollar',
  GBP: 'Britisches Pfund',
  CHF: 'Schweizer Franken',
  PLN: 'Polnischer Zloty',
  CZK: 'Tschechische Krone',
  DKK: 'Dänische Krone',
  SEK: 'Schwedische Krone',
  TRY: 'Türkische Lira',
  JPY: 'Japanischer Yen',
}

const monthly = (statistic: Statistic) =>
  (readStatistic(statistic)[0]?.points ?? []).map(({ time, value }) => ({ at: Date.parse(`${time}-01T00:00:00Z`), value }))

export const readGrowth = (statistic: Statistic): Economy['growth'] =>
  (readStatistic(statistic)[0]?.points ?? []).map(({ time, value }) => ({ quarter: time, value }))

export function readPrices(statistic: Statistic): Economy['prices'] {
  const parts = readStatistic(statistic, 'coicop18').flatMap(({ key, points }) =>
    names[key] && points.length ? [{ key, label: names[key], value: points.at(-1)!.value }] : [],
  )
  const month = Object.keys(statistic.dimension.time?.category.index ?? {}).at(-1)
  return month && parts.length ? { month, parts: parts.sort((left, right) => right.value - left.value) } : null
}

export function readCurrencies(statistic: Statistic): Economy['currencies'] {
  const rows = readStatistic(statistic, 'currency').filter((row) => currencyNames[row.key] && row.points.length)
  const day = rows
    .map((row) => row.points.at(-1)!.time)
    .sort()
    .at(-1)
  return day
    ? {
        day,
        list: Object.entries(currencyNames).flatMap(([code, name]) => {
          const points = rows.find((row) => row.key === code)?.points
          return points ? [{ code, name, value: points.at(-1)!.value, before: points.length > 1 ? points[0]!.value : null }] : []
        }),
      }
    : null
}

const ask = (dataset: string, query: string) => loadJson<Statistic>(`${BASE}/${dataset}?format=JSON&lang=de&${query}`, { timeout: 40_000 })

export const economy: Source<Economy> = {
  id: 'economy',
  name: 'Eurostat',
  what: 'Inflation, Arbeitslosigkeit, Wachstum, Zinsen und Wechselkurse',
  url: 'https://ec.europa.eu/eurostat/de',
  license: 'CC BY 4.0',
  licenseUrl: 'https://creativecommons.org/licenses/by/4.0/deed.de',
  every: 6 * HOUR,
  async load(previous) {
    const [inflation, unemployment, bonds, growth, prices, currencies] = await Promise.allSettled([
      ask('prc_hicp_minr', 'geo=DE&unit=RCH_A&coicop18=TOTAL&lastTimePeriod=37').then(monthly),
      ask('une_rt_m', 'geo=DE&unit=PC_ACT&age=TOTAL&sex=T&s_adj=SA&lastTimePeriod=37').then(monthly),
      ask('irt_lt_mcby_m', 'geo=DE&lastTimePeriod=37').then(monthly),
      ask('namq_10_gdp', 'geo=DE&na_item=B1GQ&unit=CLV_PCH_PRE&s_adj=SCA&lastTimePeriod=8').then(readGrowth),
      ask(
        'prc_hicp_minr',
        `geo=DE&unit=RCH_A&lastTimePeriod=1&${Object.keys(names)
          .map((key) => `coicop18=${key}`)
          .join('&')}`,
      ).then(readPrices),
      ask(
        'ert_bil_eur_d',
        `unit=NAC&statinfo=AVG&lastTimePeriod=22&${Object.keys(currencyNames)
          .map((code) => `currency=${code}`)
          .join('&')}`,
      ).then(readCurrencies),
    ])
    const results = [inflation, unemployment, bonds, growth, prices, currencies]
    const failed = results.find((result) => result.status === 'rejected')
    if (failed?.status === 'rejected' && results.every((result) => result.status === 'rejected')) throw failed.reason
    const take = <T>(result: PromiseSettledResult<T>, old: T | undefined, blank: T) =>
      result.status === 'fulfilled' ? result.value : (old ?? blank)
    const next: Economy = {
      inflation: take(inflation, previous?.inflation, []),
      unemployment: take(unemployment, previous?.unemployment, []),
      bonds: take(bonds, previous?.bonds, []),
      growth: take(growth, previous?.growth, []),
      prices: take(prices, previous?.prices, null),
      currencies: take(currencies, previous?.currencies, null),
    }
    if (!next.inflation.length && !next.unemployment.length) throw new UpstreamError('Eurostat liefert gerade keine Zahlen für Deutschland')
    return next
  },
}
