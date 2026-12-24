import { XMLParser } from 'fast-xml-parser'
import type { Advisory, Exploited, Severity } from '../../shared/types.ts'
import type { Source } from '../hub.ts'
import { load, loadJson, UpstreamError } from '../http.ts'
import { DAY, HOUR } from '../time.ts'
import { plainText } from './warnings.ts'

const levels: Record<string, Severity> = { niedrig: 1, mittel: 2, hoch: 3, kritisch: 4 }

interface Item {
  title?: string
  link?: string
  description?: string
  category?: string
  pubDate?: string
}

const parser = new XMLParser({ ignoreAttributes: true, parseTagValue: false, isArray: (name) => name === 'item' })

export function readAdvisories(body: string): Advisory[] {
  const feed = parser.parse(body) as { rss?: { channel?: { item?: Item[] } } }
  const items = feed.rss?.channel?.item
  if (!items) throw new UpstreamError('Der Feed des BSI ist leer')
  return items
    .flatMap((item) => {
      const link = item.link ?? ''
      const publishedAt = Date.parse(item.pubDate ?? '')
      if (!item.title || !/^https:\/\//.test(link) || Number.isNaN(publishedAt)) return []
      const tags = [...item.title.matchAll(/^\s*(?:\[([^\]]+)\]\s*)+/g)].join(' ').toLowerCase()
      const severity = levels[(item.category ?? '').toLowerCase()] ?? Object.entries(levels).find(([word]) => tags.includes(word))?.[1] ?? 1
      return [
        {
          id: /WID-SEC-\d{4}-\d+/i.exec(`${link} ${item.title}`)?.[0].toUpperCase() ?? link,
          title: plainText(item.title.replace(/^\s*(?:\[[^\]]+\]\s*)+/, '')) ?? item.title,
          severity,
          updated: /\bupdate\b/i.test(tags),
          publishedAt,
          url: link,
          description: plainText(item.description),
        },
      ]
    })
    .sort((left, right) => right.publishedAt - left.publishedAt)
}

export const security: Source<Advisory[]> = {
  id: 'security',
  name: 'BSI, CERT-Bund',
  what: 'Neue Sicherheitslücken in Software',
  url: 'https://wid.cert-bund.de',
  license: 'Quelle nennen',
  every: 15 * 60_000,
  load: async () => readAdvisories(await load('https://wid.cert-bund.de/content/public/securityAdvisory/rss')),
}

interface Catalog {
  vulnerabilities: {
    cveID: string
    vendorProject: string
    product: string
    shortDescription: string
    dateAdded: string
    knownRansomwareCampaignUse?: string
  }[]
}

export function readExploited({ vulnerabilities }: Catalog, now = Date.now()): Exploited[] {
  return vulnerabilities
    .map((entry) => ({
      id: entry.cveID,
      vendor: entry.vendorProject.trim(),
      product: entry.product.trim(),
      description: entry.shortDescription.trim(),
      ransomware: entry.knownRansomwareCampaignUse === 'Known',
      addedAt: Date.parse(`${entry.dateAdded}T12:00:00Z`),
      url: `https://nvd.nist.gov/vuln/detail/${encodeURIComponent(entry.cveID)}`,
    }))
    .filter((entry) => now - entry.addedAt < 60 * DAY)
    .sort((left, right) => right.addedAt - left.addedAt || left.vendor.localeCompare(right.vendor))
}

export const exploited: Source<Exploited[]> = {
  id: 'exploited',
  name: 'CISA, Known Exploited Vulnerabilities',
  what: 'Sicherheitslücken, die gerade wirklich ausgenutzt werden',
  url: 'https://www.cisa.gov/known-exploited-vulnerabilities-catalog',
  license: 'CC0 1.0',
  licenseUrl: 'https://creativecommons.org/publicdomain/zero/1.0/deed.de',
  every: 3 * HOUR,
  load: async () =>
    readExploited(
      await loadJson<Catalog>('https://raw.githubusercontent.com/cisagov/kev-data/main/known_exploited_vulnerabilities.json', {
        timeout: 60_000,
      }),
    ),
}
