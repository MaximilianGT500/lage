import { stateCode } from '../../shared/states.ts'
import type { Beds, Hospitals, IllnessWeek, Infections, Virus, WardLimit } from '../../shared/types.ts'
import type { Source } from '../hub.ts'
import { load, UpstreamError } from '../http.ts'
import { numeric, readTable, type Line } from '../table.ts'
import { addDays, DAY, HOUR, weekStart } from '../time.ts'

const RKI = 'https://raw.githubusercontent.com/robert-koch-institut'
const REGISTER = 'Intensivkapazitaeten_und_COVID-19-Intensivbettenbelegung_in_Deutschland'
const HISTORY = 60

const limits: [WardLimit, string][] = [
  ['staff', 'einschraenkung_personal'],
  ['space', 'einschraenkung_raum'],
  ['devices', 'einschraenkung_beatmungsgeraet'],
  ['material', 'einschraenkung_material'],
]

const add = (lines: Line[], name: string) => lines.reduce((sum, line) => sum + (numeric(line[name]) ?? 0), 0)

function readBeds(lines: Line[]): Beds {
  const occupied = add(lines, 'intensivbetten_belegt')
  const free = add(lines, 'intensivbetten_frei')
  return { occupied, free, total: occupied + free }
}

export function readHospitals(nation: Line[], regions: Line[]): Hospitals {
  const adults = nation
    .filter((line) => line.behandlungsgruppe === 'Erwachsene')
    .sort((left, right) => left.datum!.localeCompare(right.datum!))
  const last = adults.at(-1)
  if (!last || !readBeds([last]).total) throw new UpstreamError('Das Intensivregister ist gerade leer')
  const day = last.datum!
  const children = readBeds(nation.filter((line) => line.datum === day && line.behandlungsgruppe === 'Kinder'))
  const weekAgo = adults.find((line) => line.datum === addDays(day, -7))
  const latest = regions
    .map((line) => line.datum!)
    .sort()
    .at(-1)
  const count = (name: string) => numeric(last[name]) ?? 0
  const wards = {
    regular: count('betriebssituation_regulaerer_betrieb'),
    tight: count('betriebssituation_teilweise_eingeschraenkt'),
    limited: count('betriebssituation_eingeschraenkt'),
    silent: count('betriebssituation_keine_angabe'),
    reasons: limits
      .flatMap(([reason, name]) => (count(name) ? [{ reason, count: count(name) }] : []))
      .sort((left, right) => right.count - left.count),
  }
  return {
    day,
    total: readBeds([last]),
    before: weekAgo ? readBeds([weekAgo]).free : null,
    reserve: numeric(last.intensivbetten_7_tage_notfallreserve),
    children: children.total ? children : null,
    wards: wards.regular + wards.tight + wards.limited ? wards : null,
    states: regions
      .filter((line) => line.datum === latest && line.behandlungsgruppe === 'Erwachsene')
      .flatMap((line) => {
        const state = stateCode(line.bundesland_name ?? '')
        return state ? [{ state, ...readBeds([line]) }] : []
      }),
    history: adults
      .slice(-HISTORY)
      .map((line) => ({ at: Date.parse(`${line.datum}T00:00:00Z`), occupied: readBeds([line]).occupied, free: readBeds([line]).free })),
  }
}

export const hospitals: Source<Hospitals> = {
  id: 'hospitals',
  name: 'Robert Koch-Institut, DIVI-Intensivregister',
  what: 'Belegte und freie Intensivbetten, jeden Tag',
  url: `https://github.com/robert-koch-institut/${REGISTER}`,
  license: 'CC BY 4.0',
  licenseUrl: 'https://creativecommons.org/licenses/by/4.0/deed.de',
  every: 3 * HOUR,
  async load() {
    const file = async (name: string, days: number) => {
      const from = new Date(Date.now() - days * DAY).toISOString().slice(0, 10)
      return readTable(await load(`${RKI}/${REGISTER}/main/${name}`, { timeout: 60_000 }), ',', (cells) => cells[0]! >= from)
    }
    const [nation, regions] = await Promise.all([
      file('Intensivregister_Deutschland_Kapazitaeten.csv', HISTORY + 30),
      file('Intensivregister_Bundeslaender_Kapazitaeten.csv', 30),
    ])
    return readHospitals(nation, regions)
  },
}

const byWeek = (left: { week: string }, right: { week: string }) => left.week.localeCompare(right.week)

export function readIllness(lines: Line[]): { weeks: IllnessWeek[]; rank: number | null } {
  const weeks = new Map<string, IllnessWeek>()
  for (const line of lines) {
    const week = line.Kalenderwoche ?? ''
    const entry = weeks.get(week) ?? { week, at: weekStart(week), colds: null, flu: null }
    if (line.Erkrankung === 'ARE') entry.colds = numeric(line.Inzidenz)
    if (line.Erkrankung === 'ILI') entry.flu = numeric(line.Inzidenz)
    weeks.set(week, entry)
  }
  const sorted = [...weeks.values()].sort(byWeek)
  const last = sorted.at(-1)
  const earlier = sorted.slice(-261, -1).flatMap((entry) => entry.colds ?? [])
  return {
    weeks: sorted.slice(-52),
    rank: last?.colds != null && earlier.length > 100 ? earlier.filter((value) => value < last.colds!).length / earlier.length : null,
  }
}

const sewageTypes: [Virus, string][] = [
  ['covid', 'SARS-CoV-2'],
  ['flu', 'Influenza A+B'],
  ['rsv', 'RSV A+B'],
]

export function readSewage(lines: Line[]): Infections['sewage'] {
  return sewageTypes.flatMap(([virus, type]) => {
    const points = lines
      .filter((line) => line.typ === type)
      .flatMap((line) => {
        const value = numeric(line.vorhersage) ?? numeric(line.viruslast_normalisiert)
        return value === null ? [] : [{ at: Date.parse(`${line.datum}T00:00:00Z`), value: Math.round(value) }]
      })
      .sort((left, right) => left.at - right.at)
      .slice(-52)
    return points.length ? [{ virus, points }] : []
  })
}

const lastTwo = (weeks: string[]) => [...new Set(weeks)].sort().slice(-2)

export function readDoctors(lines: Line[]): Infections['doctors'] {
  const [before, week] = lastTwo(lines.map((line) => line.Kalenderwoche ?? ''))
  if (!week) return null
  const value = (state: string, when: string | undefined) =>
    numeric(lines.find((line) => line.Kalenderwoche === when && line.Bundesland === state)?.ARE_Konsultationsinzidenz)
  const total = value('Bundesweit', week)
  if (total === null) return null
  return {
    week,
    total,
    states: [...new Set(lines.map((line) => line.Bundesland ?? ''))].flatMap((name) => {
      const state = stateCode(name)
      const now = value(name, week)
      return state && now !== null ? [{ state, value: now, before: value(name, before) }] : []
    }),
  }
}

export function readClinics(lines: Line[]): Infections['clinics'] {
  const all = lines.filter((line) => line.SARI === 'Gesamt')
  const [before, week] = lastTwo(all.map((line) => line.Kalenderwoche ?? ''))
  const value = (age: string, when: string | undefined) =>
    numeric(all.find((line) => line.Kalenderwoche === when && line.Altersgruppe === age)?.Hospitalisierungsinzidenz)
  const total = week ? value('00+', week) : null
  if (!week || total === null) return null
  const ages = [
    ['0-4', '0 bis 4 Jahre'],
    ['5-14', '5 bis 14 Jahre'],
    ['15-34', '15 bis 34 Jahre'],
    ['35-59', '35 bis 59 Jahre'],
    ['60-79', '60 bis 79 Jahre'],
    ['80+', 'ab 80 Jahren'],
  ] as const
  return {
    week,
    total,
    before: value('00+', before),
    ages: ages.flatMap(([age, label]) => (value(age, week) === null ? [] : [{ label, value: value(age, week)! }])),
  }
}

export function readInfluenza(lines: Line[]): Infections['influenza'] {
  const sorted = lines.map((line) => ({ week: line.Meldewoche ?? '', cases: numeric(line.Fallzahl) })).sort(byWeek)
  const last = sorted.at(-1)
  return last && last.cases !== null ? { week: last.week, cases: last.cases, before: sorted.at(-2)?.cases ?? null } : null
}

const recent = (weeks: number, now = Date.now()) => {
  const from = new Date(now - weeks * 7 * DAY).getUTCFullYear()
  return (text: string | undefined) => Number(text?.slice(0, 4)) >= from
}

export const infections: Source<Infections> = {
  id: 'infections',
  name: 'Robert Koch-Institut',
  what: 'Atemwegsinfekte aus Umfrage, Praxen, Kliniken und Abwasser',
  url: 'https://github.com/robert-koch-institut',
  license: 'CC BY 4.0',
  licenseUrl: 'https://creativecommons.org/licenses/by/4.0/deed.de',
  every: 6 * HOUR,
  async load(previous) {
    const file = (path: string) => load(`${RKI}/${path}`, { timeout: 60_000 })
    const lately = recent(60)
    const [web, sewage, doctors, clinics, influenza] = await Promise.allSettled([
      file('GrippeWeb_Daten_des_Wochenberichts/main/GrippeWeb_Daten_des_Wochenberichts.tsv').then((body) =>
        readIllness(readTable(body, '\t', (cells) => cells[3] === '00+' && cells[4] === 'Bundesweit')),
      ),
      file('Abwassersurveillance_AMELAG/main/amelag_aggregierte_kurve.tsv').then((body) => readSewage(readTable(body, '\t'))),
      file('ARE-Konsultationsinzidenz/main/ARE-Konsultationsinzidenz.tsv').then((body) =>
        readDoctors(readTable(body, '\t', (cells) => cells[4] === '00+' && lately(cells[1]))),
      ),
      file('SARI-Hospitalisierungsinzidenz/main/SARI-Hospitalisierungsinzidenz.tsv').then((body) =>
        readClinics(readTable(body, '\t', (cells) => lately(cells[1]))),
      ),
      file('Influenzafaelle_in_Deutschland/main/IfSG_Influenzafaelle.tsv').then((body) =>
        readInfluenza(readTable(body, '\t', (cells) => cells[1] === 'Deutschland' && cells[3] === '00+' && lately(cells[0]))),
      ),
    ])
    const take = <T>(result: PromiseSettledResult<T>, fallback: T) => (result.status === 'fulfilled' ? result.value : fallback)
    if ([web, sewage, doctors, clinics, influenza].every((result) => result.status === 'rejected'))
      throw web.status === 'rejected' && web.reason instanceof UpstreamError
        ? web.reason
        : new UpstreamError('Die Daten des RKI ließen sich nicht lesen')
    return {
      ...take(web, { weeks: previous?.weeks ?? [], rank: previous?.rank ?? null }),
      sewage: take(sewage, previous?.sewage ?? []),
      doctors: take(doctors, previous?.doctors ?? null),
      clinics: take(clinics, previous?.clinics ?? null),
      influenza: take(influenza, previous?.influenza ?? null),
    }
  },
}
