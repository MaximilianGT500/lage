import { XMLParser } from 'fast-xml-parser'
import { stateCode, stateNames } from '../../shared/states.ts'
import type { Holidays, Recall } from '../../shared/types.ts'
import type { Source } from '../hub.ts'
import { load, loadJson, UpstreamError } from '../http.ts'
import { addDays, berlin, DAY } from '../time.ts'
import { plainText } from './warnings.ts'

interface HolidayAnswer {
  startDate: string
  endDate: string
  name: { language: string; text: string }[]
  nationwide: boolean
  subdivisions?: { code: string }[]
  groups?: { code: string }[]
}

const landOf = (code: string) => /^DE-([A-Z]{2})$/.exec(code)?.[1]

export function readHolidays(days: HolidayAnswer[], schools: HolidayAnswer[]): Holidays {
  const nameOf = (entry: HolidayAnswer) => entry.name.find((name) => name.language === 'DE')?.text ?? entry.name[0]?.text ?? 'Frei'
  return {
    days: days
      .map((entry) => ({
        day: entry.startDate,
        name: nameOf(entry),
        nationwide: entry.nationwide,
        states: entry.nationwide
          ? Object.keys(stateNames)
          : [...new Set((entry.subdivisions ?? []).flatMap(({ code }) => /^DE-([A-Z]{2})/.exec(code)?.[1] ?? []))].sort(),
      }))
      .filter((entry) => entry.states.length)
      .sort((left, right) => left.day.localeCompare(right.day)),
    breaks: schools
      .filter((entry) => !entry.groups?.length || entry.groups.some(({ code }) => !code.endsWith('-BBS')))
      .flatMap((entry) =>
        (entry.nationwide ? Object.keys(stateNames) : (entry.subdivisions ?? []).flatMap(({ code }) => landOf(code) ?? [])).map(
          (state) => ({ from: entry.startDate, to: entry.endDate, name: nameOf(entry), state }),
        ),
      )
      .sort((left, right) => left.from.localeCompare(right.from) || left.state.localeCompare(right.state)),
  }
}

export const holidays: Source<Holidays> = {
  id: 'holidays',
  name: 'OpenHolidays API',
  what: 'Schulferien und Feiertage aller Bundesländer',
  url: 'https://www.openholidaysapi.org',
  license: 'ODbL 1.0',
  licenseUrl: 'https://opendatacommons.org/licenses/odbl/1-0/',
  every: DAY,
  async load() {
    const { day } = berlin(Date.now())
    const query = `countryIsoCode=DE&languageIsoCode=DE&validFrom=${day}&validTo=${addDays(day, 370)}`
    const [days, schools] = await Promise.all([
      loadJson<HolidayAnswer[]>(`https://openholidaysapi.org/PublicHolidays?${query}`),
      loadJson<HolidayAnswer[]>(`https://openholidaysapi.org/SchoolHolidays?${query}`),
    ])
    if (!days.length) throw new UpstreamError('openholidaysapi.org nennt gerade keine Feiertage')
    return readHolidays(days, schools)
  },
}

interface Item {
  title?: string
  link?: string
  description?: string
  pubDate?: string
}

const parser = new XMLParser({ ignoreAttributes: true, parseTagValue: false, isArray: (name) => name === 'item' })

function fields(description: string) {
  const found = new Map<string, string>()
  for (const part of description.split(/<br\s*\/?>/i)) {
    const match = /<b>\s*([^<]+?)\s*:?\s*<\/b>\s*:?([\s\S]*)/i.exec(part)
    const value = plainText(match?.[2])?.replace(/\s+/g, ' ')
    if (match && value) found.set(match[1]!.toLocaleLowerCase('de'), value)
  }
  return (start: string) => [...found].find(([label]) => label.startsWith(start))?.[1] ?? null
}

export function readRecalls(body: string): Recall[] {
  const feed = parser.parse(body) as { rss?: { channel?: { item?: Item[] } } }
  const items = feed.rss?.channel?.item
  if (!items) throw new UpstreamError('Der Feed von lebensmittelwarnung.de ist leer')
  return items
    .flatMap((item): Recall[] => {
      const url = (item.link ?? '').trim()
      const publishedAt = Date.parse(item.pubDate ?? '')
      const title = plainText(item.title)
      if (!title || !/^https:\/\//.test(url) || Number.isNaN(publishedAt)) return []
      const field = fields(item.description ?? '')
      const lands = field('betroffene')
      const states =
        lands && /bundesweit|alle bundesländer/i.test(lands)
          ? Object.keys(stateNames)
          : (lands ?? '').split(/,|;| und /).flatMap((name) => stateCode(name) ?? [])
      return [
        {
          id: url,
          title,
          publishedAt,
          url,
          maker: field('hersteller') ?? field('kontakt'),
          reasons: (field('grund') ?? '')
            .split(/[,;]/)
            .map((reason) => reason.trim())
            .filter(Boolean),
          batch: field('chargennummer'),
          states: [...new Set(states)].sort(),
        },
      ]
    })
    .sort((left, right) => right.publishedAt - left.publishedAt)
    .slice(0, 200)
}

export const recalls: Source<Recall[]> = {
  id: 'recalls',
  name: 'Lebensmittelwarnung.de, Bund und Länder',
  what: 'Rückrufe von Lebensmitteln, Kosmetik und Alltagsprodukten',
  url: 'https://www.lebensmittelwarnung.de',
  license: 'Quelle nennen',
  every: 30 * 60_000,
  load: async () =>
    readRecalls(
      await load('https://www.lebensmittelwarnung.de/___LMW-Redaktion/RSSNewsfeed/Functions/RssFeeds/rssnewsfeed_Alle_DE.xml?nn=314268', {
        timeout: 40_000,
      }),
    ),
}
