import type { Gas } from '../../shared/types.ts'
import type { Source } from '../hub.ts'
import { load, UpstreamError } from '../http.ts'
import type { Store } from '../store.ts'
import { DAY, fromBerlin, HOUR } from '../time.ts'
import { plainText } from './warnings.ts'

const PAGE = 'https://www.bundesnetzagentur.de/DE/Gasversorgung/aktuelle_gasversorgung/start.html'
const months = ['januar', 'februar', 'märz', 'april', 'mai', 'juni', 'juli', 'august', 'september', 'oktober', 'november', 'dezember']
const stages = { frühwarnstufe: 'early', alarmstufe: 'alarm', notfallstufe: 'emergency' } as const

const decimal = (value: string | undefined) => (value ? Number(value.replaceAll('.', '').replace(',', '.')) : null)

export function readGas(page: string): Omit<Gas, 'history'> {
  const text = (plainText(page.replace(/<(script|style)\b[^>]*>[\s\S]*?<\/\1>/gi, ' ')) ?? '').replace(/\s+/g, ' ')
  const dated = /Lagebewertung vom (\d{1,2})\. (\p{L}+) (\d{4})/u.exec(text)
  const level = /Speicher in Deutschland[^.]{0,60}?(\d{1,3}(?:,\d+)?) ?(?:%|Prozent) ?\((\d{1,3}(?:,\d+)?) ?TWh\)/.exec(text)
  const month = dated ? months.indexOf(dated[2]!.toLocaleLowerCase('de')) : -1
  if (!dated || !level || month < 0) throw new UpstreamError('Die Bundesnetzagentur hat ihren Lagebericht umgebaut')
  const pipes = /Pipelines wurden vom ([\d.]+?)\.? ?[-–] ?([\d.]+?)\.? insgesamt ([\d.,]+) ?TWh/.exec(text)
  const ships = /LNG-Terminals sind im selben Zeitraum ([\d.,]+) ?TWh/.exec(text)
  const used = /Auslastung der LNG-Terminals von ([\d,]+) ?(?:%|Prozent)/.exec(text)
  const stage = /gilt die ?(Frühwarnstufe|Alarmstufe|Notfallstufe)/i.exec(text)?.[1]?.toLocaleLowerCase('de') as
    keyof typeof stages | undefined
  return {
    assessedAt: fromBerlin(`${dated[3]}-${String(month + 1).padStart(2, '0')}-${dated[1]!.padStart(2, '0')} 12:00`),
    percent: decimal(level[1])!,
    terawattHours: decimal(level[2])!,
    imports: pipes
      ? { from: pipes[1]!, to: pipes[2]!, pipeline: decimal(pipes[3])!, lng: decimal(ships?.[1]), utilization: decimal(used?.[1]) }
      : null,
    stage: stage ? stages[stage] : null,
    stable: /Gasversorgung in Deutschland ist stabil/i.test(text),
  }
}

export function gasHistory(store: Store, now = Date.now()) {
  const samples = store.read('gas.level', now - 400 * DAY)
  const step = Math.max(1, Math.ceil(samples.length / 60))
  return samples.filter((_, index) => (samples.length - 1 - index) % step === 0).map(({ at, value }) => ({ at, percent: value }))
}

export const gasSource = (store: Store): Source<Omit<Gas, 'history'>> => ({
  id: 'gas',
  name: 'Bundesnetzagentur, Lagebericht Gas',
  what: 'Füllstand der Gasspeicher und Importe',
  url: PAGE,
  license: 'Quelle nennen',
  every: 3 * HOUR,
  async load() {
    const gas = readGas(await load(PAGE))
    store.add('gas.level', gas.assessedAt, gas.percent)
    return gas
  },
})
