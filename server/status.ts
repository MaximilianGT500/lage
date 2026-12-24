import type {
  Advisory,
  Air,
  Area,
  AreaId,
  Avalanches,
  Economy,
  Exploited,
  Frequency,
  Fuel,
  Gas,
  Gauge,
  Health,
  Hospitals,
  Incident,
  Infections,
  Network,
  Platform,
  Pollen,
  PollenKind,
  Quake,
  Radiation,
  Recall,
  Sector,
  Severity,
  SpaceWeather,
  State,
  Status,
  TrafficItem,
  Warning,
} from '../shared/types.ts'
import { config } from './config.ts'
import type { Hub } from './hub.ts'
import type { PowerData } from './sources/power.ts'
import type { ServiceData } from './sources/services.ts'
import type { WarningData } from './sources/warnings.ts'
import { addDays, berlin, DAY } from './time.ts'

const whole = new Intl.NumberFormat('de-DE')
const decimal = new Intl.NumberFormat('de-DE', { minimumFractionDigits: 1, maximumFractionDigits: 1 })
const share = new Intl.NumberFormat('de-DE', { style: 'percent', maximumFractionDigits: 0 })
const count = (value: number, one: string, many: string) => `${whole.format(value)} ${value === 1 ? one : many}`

const rank: Record<State, number> = { unknown: 0, ok: 1, notice: 2, problem: 3 }
const worst = (states: State[]): State => states.reduce((left, right) => (rank[right] > rank[left] ? right : left), 'unknown' as State)
const ledBy = (main: State, ...others: State[]): State => {
  const all = worst([main, ...others])
  return main === 'unknown' && all === 'ok' ? 'unknown' : all
}
const strongest = (items: { severity: Severity }[]) => Math.max(0, ...items.map((item) => item.severity))
const byWarnings = (items: { severity: Severity }[]): State => (!items.length ? 'ok' : strongest(items) >= 3 ? 'problem' : 'notice')
const sentences = (...parts: (string | null | false | undefined)[]) => parts.filter(Boolean).join('. ')

const kindArea: Record<Warning['kind'], AreaId> = { civil: 'weather', weather: 'weather', flood: 'flood', police: 'weather' }
const sectorArea: Record<Sector, AreaId> = {
  power: 'power',
  water: 'drinking',
  telecom: 'telephone',
  heat: 'gas',
  health: 'health',
  traffic: 'traffic',
}
const pollenNames: Record<PollenKind, string> = {
  hazel: 'Hasel',
  alder: 'Erle',
  ash: 'Esche',
  birch: 'Birke',
  grasses: 'Gräser',
  rye: 'Roggen',
  mugwort: 'Beifuß',
  ambrosia: 'Ambrosia',
}
const gasStages: Record<NonNullable<Gas['stage']>, string> = {
  early: 'Es gilt die Frühwarnstufe, die erste von dreien',
  alarm: 'Es gilt die Alarmstufe, die zweite von dreien',
  emergency: 'Es gilt die Notfallstufe',
}

export const activeWarnings = (hub: Hub, now = Date.now()) =>
  (hub.get<WarningData>('warnings')?.warnings ?? []).filter((warning) => warning.endsAt === null || warning.endsAt > now)

export function groupWarnings(list: Warning[]): Incident[] {
  const groups = new Map<string, Warning[]>()
  for (const warning of list) {
    const key = warning.kind === 'civil' || warning.kind === 'police' ? warning.id : `${warning.kind}|${warning.title}`
    groups.set(key, [...(groups.get(key) ?? []), warning])
  }
  return [...groups].map(([key, items]) => {
    const first = items[0]!
    const single = items.length === 1
    return {
      id: single ? first.id : key,
      title: first.title,
      text: single ? (first.area ?? first.sender ?? '') : `${count(items.length, 'Warnung', 'Warnungen')} gleicher Art`,
      severity: strongest(items) as Severity,
      area: first.sector ? sectorArea[first.sector] : kindArea[first.kind],
      path: single ? `/warnungen/${encodeURIComponent(first.id)}` : `/warnungen?art=${first.kind}&q=${encodeURIComponent(first.title)}`,
      count: items.length,
      states: [...new Set(items.flatMap((item) => item.states))].sort(),
      startsAt: Math.max(...items.map((item) => item.startsAt)),
    }
  })
}

export function pollenToday({ day, regions }: Pollen, now = Date.now()) {
  const today = berlin(now).day
  const index = [0, 1, 2].find((ahead) => addDays(day, ahead) === today)
  if (index === undefined) return null
  return (Object.keys(pollenNames) as PollenKind[])
    .map((kind) => ({ kind, level: Math.max(0, ...regions.map((region) => region.values[kind][index] ?? 0)) }))
    .filter((entry) => entry.level >= 1)
    .sort((left, right) => right.level - left.level)
}

const briefly: Partial<Record<Area['id'], string>> = { gas: 'Gas', internet: 'Internet', telephone: 'Notruf', health: 'Kliniken' }

export function createStatus(hub: Hub, now = Date.now()): Status {
  const usable = (id: Parameters<Hub['info']>[0]) => hub.get(id) !== null && !hub.info(id).stale
  const fresh = <T>(id: Parameters<Hub['info']>[0]) => (usable(id) ? hub.get<T>(id) : null)
  const at = (id: Parameters<Hub['info']>[0]) => hub.info(id).updatedAt
  const warnings = activeWarnings(hub, now).filter((warning) => !warning.allClear)
  const of = (sector: Sector) => warnings.filter((warning) => warning.sector === sector)
  const incidents = groupWarnings(warnings)
  const areas: Area[] = []

  const official = (list: Warning[], fine: string, one: string, many: string): { state: State; text: string } =>
    !usable('warnings')
      ? { state: 'unknown', text: 'Die Warnungen des Bundes sind gerade nicht abrufbar' }
      : list.length
        ? { state: byWarnings(list), text: `${count(list.length, one, many)}` }
        : { state: 'ok', text: fine }

  const power = fresh<PowerData>('power')?.now
  const frequency = fresh<Frequency>('frequency')
  const blackout = official(
    of('power'),
    'Keine Stromausfälle gemeldet',
    'amtliche Meldung zu Stromausfall',
    'amtliche Meldungen zu Stromausfällen',
  )
  const swing = frequency ? Math.abs(frequency.deviationMillihertz) : null
  const grid: State = swing === null ? 'unknown' : swing >= 200 ? 'problem' : swing >= 100 ? 'notice' : 'ok'
  const shaky = grid === 'problem' || grid === 'notice'
  areas.push({
    id: 'power',
    name: 'Strom',
    critical: true,
    path: '/strom',
    state: ledBy(blackout.state, grid),
    text: sentences(
      blackout.text,
      power && `Netz zu ${share.format(power.utilization)} der Wochenspitze ausgelastet`,
      shaky && `Netzfrequenz weicht um ${swing} mHz ab`,
    ),
    updatedAt: at('warnings'),
  })
  if (shaky)
    incidents.push({
      id: 'frequency',
      title: 'Netzfrequenz weicht ab',
      text: `${frequency!.hertz.toLocaleString('de-DE')} Hz statt 50 Hz`,
      severity: grid === 'problem' ? 4 : 2,
      area: 'power',
      path: '/strom',
      count: 1,
      states: [],
      startsAt: frequency!.measuredAt,
    })

  const gas = fresh<Omit<Gas, 'history'>>('gas')
  const heat = official(of('heat'), 'Keine Ausfälle gemeldet', 'amtliche Meldung zu Gas oder Wärme', 'amtliche Meldungen zu Gas oder Wärme')
  const supply: State = !gas ? 'unknown' : gas.stage === 'emergency' ? 'problem' : gas.stage === 'alarm' || !gas.stable ? 'notice' : 'ok'
  areas.push({
    id: 'gas',
    name: 'Gas und Wärme',
    critical: true,
    path: '/gas',
    state: ledBy(heat.state, supply),
    text: sentences(heat.text, gas && `Speicher zu ${decimal.format(gas.percent)} % gefüllt`),
    updatedAt: at('gas') ?? at('warnings'),
  })
  if (gas?.stage === 'alarm' || gas?.stage === 'emergency')
    incidents.push({
      id: 'gas',
      title: gas.stage === 'alarm' ? 'Alarmstufe beim Gas' : 'Notfallstufe beim Gas',
      text: gasStages[gas.stage],
      severity: gas.stage === 'alarm' ? 3 : 4,
      area: 'gas',
      path: '/gas',
      count: 1,
      states: [],
      startsAt: gas.assessedAt,
    })

  const drinking = official(
    of('water'),
    'Keine Einschränkungen gemeldet',
    'Ort mit Einschränkungen beim Trinkwasser',
    'Orte mit Einschränkungen beim Trinkwasser',
  )
  areas.push({
    id: 'drinking',
    name: 'Trinkwasser',
    critical: true,
    path: '/warnungen?bereich=water',
    ...drinking,
    updatedAt: at('warnings'),
  })

  const services = fresh<ServiceData>('services')
  const measuring = services && !services.offline ? services.services : null
  const network = fresh<Network>('network')
  const platforms = fresh<Platform[]>('platforms') ?? []
  const down = measuring?.filter((service) => service.state === 'problem') ?? []
  const broken = platforms.filter((platform) => platform.state === 'problem')
  const measured: State = !measuring ? 'unknown' : down.length ? 'notice' : 'ok'
  const wide: State = network?.state ?? 'unknown'
  const disturbed = wide === 'problem' || wide === 'notice'
  const online = measuring?.filter((service) => service.state === 'ok').length ?? 0
  areas.push({
    id: 'internet',
    name: 'Internet und Dienste',
    critical: true,
    path: '/ausfaelle',
    state: ledBy(measured, wide, broken.length ? 'notice' : 'unknown'),
    text: sentences(
      disturbed && 'IODA misst Störungen im deutschen Internet',
      measuring ? `${online} von ${measuring.length} geprüften Diensten erreichbar` : 'Unsere Messung läuft gerade nicht',
      broken.length > 0 && `${broken.map((platform) => platform.name).join(', ')} mit Störung`,
    ),
    updatedAt: at('services'),
  })
  for (const service of down)
    incidents.push({
      id: `service-${service.id}`,
      title: `${service.name} nicht erreichbar`,
      text: 'Von unserem Server aus gemessen',
      severity: 2,
      area: 'internet',
      path: '/ausfaelle',
      count: 1,
      states: [],
      startsAt: service.downSince,
    })
  for (const platform of broken)
    incidents.push({
      id: `platform-${platform.id}`,
      title: `Störung bei ${platform.name}`,
      text: 'Vom Anbieter selbst gemeldet',
      severity: 2,
      area: 'internet',
      path: '/ausfaelle',
      count: 1,
      states: [],
      startsAt: null,
    })
  if (disturbed)
    incidents.push({
      id: 'network',
      title: 'Störungen im deutschen Internet',
      text: 'Gemessen von IODA',
      severity: wide === 'problem' ? 4 : 3,
      area: 'internet',
      path: '/ausfaelle',
      count: 1,
      states: [],
      startsAt: network!.alerts.find((alert) => alert.endedAt === null)?.startedAt ?? null,
    })

  const phone = official(
    of('telecom'),
    'Keine Störungen beim Notruf gemeldet',
    'Meldung zu Notruf oder Telefon',
    'Meldungen zu Notruf oder Telefon',
  )
  areas.push({
    id: 'telephone',
    name: 'Notruf und Telefon',
    critical: true,
    path: '/warnungen?bereich=telecom',
    ...phone,
    updatedAt: at('warnings'),
  })

  const health = fresh<Health>('health')
  const hospitals = fresh<Hospitals>('hospitals')
  const freeShare = hospitals ? hospitals.total.free / hospitals.total.total : null
  const wards: State = freeShare === null ? 'unknown' : freeShare < 0.05 ? 'problem' : freeShare < 0.1 ? 'notice' : 'ok'
  const sick = health?.services.filter((service) => service.state !== 'ok') ?? []
  areas.push({
    id: 'health',
    name: 'Kliniken und Praxen',
    critical: true,
    path: '/gesundheit',
    state: worst([wards, ...(health?.services.map((service) => service.state) ?? [])]),
    text: sentences(
      hospitals ? `${whole.format(hospitals.total.free)} Intensivbetten frei` : null,
      !health
        ? 'Die gematik ist gerade nicht abrufbar'
        : sick.length
          ? sick.map((service) => `${service.name}: ${service.detail}`).join('. ')
          : 'E-Rezept und Patientenakte laufen',
    ),
    updatedAt: at('hospitals') ?? at('health'),
  })
  for (const service of sick)
    incidents.push({
      id: `health-${service.id}`,
      title: `${service.name} gestört`,
      text: service.detail,
      severity: service.state === 'problem' ? 3 : 1,
      area: 'health',
      path: '/ausfaelle',
      count: 1,
      states: [],
      startsAt: health!.measuredAt,
    })
  if (wards === 'problem' || wards === 'notice')
    incidents.push({
      id: 'wards',
      title: 'Intensivstationen fast voll',
      text: `Nur ${share.format(freeShare!)} der Betten frei`,
      severity: wards === 'problem' ? 4 : 3,
      area: 'health',
      path: '/gesundheit',
      count: 1,
      states: [],
      startsAt: at('hospitals'),
    })

  const traffic = fresh<TrafficItem[]>('traffic')
  const blocked = traffic?.filter((item) => item.blocked) ?? []
  areas.push({
    id: 'traffic',
    name: 'Autobahnen',
    critical: true,
    path: '/verkehr',
    state: traffic ? (blocked.length ? 'notice' : 'ok') : 'unknown',
    text: !traffic
      ? 'Die Autobahn GmbH ist gerade nicht abrufbar'
      : blocked.length
        ? `${count(blocked.length, 'Vollsperrung', 'Vollsperrungen')}, ${count(traffic.length - blocked.length, 'weitere Meldung', 'weitere Meldungen')}`
        : `Keine Vollsperrung, ${count(traffic.length, 'Meldung', 'Meldungen')}`,
    updatedAt: at('traffic'),
  })

  const storms = warnings.filter((warning) => warning.kind === 'weather')
  areas.push({
    id: 'weather',
    name: 'Wetter',
    critical: false,
    path: '/warnungen?art=weather',
    ...official(storms, 'Keine Wetterwarnungen', 'Wetterwarnung', 'Wetterwarnungen'),
    updatedAt: at('warnings'),
  })
  const slopes = fresh<Avalanches>('avalanches')?.regions.filter((region) => region.level >= 4) ?? []
  if (slopes.length)
    incidents.push({
      id: 'avalanches',
      title: 'Große Lawinengefahr',
      text: slopes.map((region) => region.name).join(', '),
      severity: slopes.some((region) => region.level === 5) ? 4 : 3,
      area: 'weather',
      path: '/wetter',
      count: slopes.length,
      states: ['BY'],
      startsAt: at('avalanches'),
    })

  const floods = warnings.filter((warning) => warning.kind === 'flood')
  const gauges = fresh<Gauge[]>('water')
  const high = gauges?.filter((gauge) => gauge.state === 'high' || gauge.state === 'extreme') ?? []
  const flood = official(floods, 'Keine Hochwasserwarnungen', 'Hochwasserwarnung', 'Hochwasserwarnungen')
  areas.push({
    id: 'flood',
    name: 'Hochwasser',
    critical: false,
    path: '/pegel',
    state: ledBy(
      flood.state,
      gauges ? (high.some((gauge) => gauge.state === 'extreme') ? 'problem' : high.length ? 'notice' : 'ok') : 'unknown',
    ),
    text: gauges ? `${flood.text}, ${count(high.length, 'Pegel', 'Pegel')} über dem üblichen Hochwasser` : flood.text,
    updatedAt: at('water') ?? at('warnings'),
  })

  const air = fresh<Air>('air')
  const good = air ? air.levels[0] + air.levels[1] : 0
  const bad = air ? air.levels[3] + air.levels[4] : 0
  const badShare = air ? bad / air.stations.length : 0
  areas.push({
    id: 'air',
    name: 'Luft',
    critical: false,
    path: '/luft',
    state: air ? (badShare >= 0.5 ? 'problem' : badShare >= 0.05 ? 'notice' : 'ok') : 'unknown',
    text: air
      ? `An ${share.format(good / air.stations.length)} der Messstellen gut oder sehr gut${bad ? `, an ${whole.format(bad)} schlecht` : ''}`
      : 'Das Umweltbundesamt ist gerade nicht abrufbar',
    updatedAt: at('air'),
  })
  if (air && badShare >= 0.05)
    incidents.push({
      id: 'air',
      title: 'Schlechte Luft',
      text: `An ${whole.format(bad)} von ${whole.format(air.stations.length)} Messstellen`,
      severity: badShare >= 0.25 ? 3 : 2,
      area: 'air',
      path: '/luft?ansicht=schlecht',
      count: bad,
      states: [...new Set(air.stations.filter((station) => station.level >= 3).flatMap((station) => station.state ?? []))].sort(),
      startsAt: air.measuredAt,
    })

  const flying = fresh<Pollen>('pollen')
  const blooming = flying && pollenToday(flying, now)
  areas.push({
    id: 'pollen',
    name: 'Pollenflug',
    critical: false,
    path: '/luft',
    state: blooming ? ((blooming[0]?.level ?? 0) >= 2.5 ? 'notice' : 'ok') : 'unknown',
    text: blooming
      ? blooming.length
        ? `${blooming.map(({ kind }) => pollenNames[kind]).join(', ')}, höchstens ${blooming[0]!.level >= 2.5 ? 'stark' : blooming[0]!.level >= 1.5 ? 'mittel' : 'gering'}`
        : 'Kein nennenswerter Pollenflug'
      : 'Die Pollenvorhersage ist gerade nicht abrufbar',
    updatedAt: at('pollen'),
  })

  const radiation = fresh<Radiation>('radiation')
  areas.push({
    id: 'radiation',
    name: 'Strahlung',
    critical: false,
    path: '/umwelt',
    state: radiation ? (radiation.raised.length > 2 ? 'problem' : radiation.raised.length ? 'notice' : 'ok') : 'unknown',
    text: radiation
      ? radiation.raised.length
        ? `${count(radiation.raised.length, 'Messstelle', 'Messstellen')} über 0,3 µSv/h`
        : `Unauffällig an ${whole.format(radiation.active)} Messstellen`
      : 'Das BfS ist gerade nicht abrufbar',
    updatedAt: at('radiation'),
  })
  if (radiation?.raised.length)
    incidents.push({
      id: 'radiation',
      title: 'Erhöhte Strahlung gemessen',
      text: radiation.raised
        .slice(0, 3)
        .map((station) => station.name)
        .join(', '),
      severity: radiation.raised.length > 2 ? 4 : 2,
      area: 'radiation',
      path: '/umwelt',
      count: radiation.raised.length,
      states: [],
      startsAt: radiation.measuredAt,
    })

  for (const quake of (hub.get<Quake[]>('quakes') ?? []).filter((entry) => entry.magnitude >= 3 && now - entry.at < DAY)) {
    incidents.push({
      id: `quake-${quake.id}`,
      title: `Erdbeben der Stärke ${decimal.format(quake.magnitude)}`,
      text: quake.place,
      severity: quake.magnitude >= 5 ? 4 : quake.magnitude >= 4 ? 3 : 1,
      area: 'radiation',
      path: '/umwelt',
      count: 1,
      states: [],
      startsAt: quake.at,
    })
  }

  const space = fresh<SpaceWeather>('space')
  areas.push({
    id: 'space',
    name: 'Sonnensturm',
    critical: false,
    path: '/umwelt',
    state: space ? (space.kp >= 8 ? 'problem' : space.kp >= 5 ? 'notice' : 'ok') : 'unknown',
    text: space
      ? `Kp-Index ${decimal.format(space.kp)}, ${space.kp >= 5 ? 'das Erdmagnetfeld ist gestört' : space.kp >= 4 ? 'etwas unruhig' : 'ruhig'}`
      : 'Das GFZ ist gerade nicht abrufbar',
    updatedAt: at('space'),
  })
  if (space && space.kp >= 6)
    incidents.push({
      id: 'space',
      title: 'Sonnensturm',
      text: `Kp-Index ${decimal.format(space.kp)}, Polarlichter sind möglich`,
      severity: space.kp >= 8 ? 3 : 1,
      area: 'space',
      path: '/umwelt',
      count: 1,
      states: [],
      startsAt: space.measuredAt,
    })

  const infections = fresh<Infections>('infections')
  const week = infections?.weeks.at(-1)
  const rare = infections?.rank != null && infections.rank >= 0.9
  areas.push({
    id: 'infections',
    name: 'Atemwegsinfekte',
    critical: false,
    path: '/gesundheit',
    state: week?.colds != null ? (rare ? 'notice' : 'ok') : 'unknown',
    text:
      week?.colds != null
        ? `${whole.format(week.colds)} je 100.000 Menschen in einer Woche${rare ? `, mehr als in ${share.format(infections!.rank!)} der Wochen aus 5 Jahren` : ''}`
        : 'Das RKI ist gerade nicht abrufbar',
    updatedAt: at('infections'),
  })

  const recalls = fresh<Recall[]>('recalls')
  const recent = recalls?.filter((recall) => now - recall.publishedAt < DAY).length ?? 0
  const weekly = recalls?.filter((recall) => now - recall.publishedAt < 7 * DAY).length ?? 0
  areas.push({
    id: 'recalls',
    name: 'Rückrufe',
    critical: false,
    path: '/rueckrufe',
    state: recalls ? (recent ? 'notice' : 'ok') : 'unknown',
    text: recalls
      ? `${recent ? `${count(recent, 'neuer Rückruf', 'neue Rückrufe')} in 24 Stunden` : 'Heute nichts Neues'}, ${whole.format(weekly)} in 7 Tagen`
      : 'Lebensmittelwarnung.de ist gerade nicht abrufbar',
    updatedAt: at('recalls'),
  })

  const advisories = fresh<Advisory[]>('security')
  const critical = advisories?.filter((advisory) => now - advisory.publishedAt < DAY && advisory.severity === 4) ?? []
  const attacked = fresh<Exploited[]>('exploited')?.filter((entry) => now - entry.addedAt < 7 * DAY).length ?? 0
  areas.push({
    id: 'security',
    name: 'IT-Sicherheit',
    critical: false,
    path: '/it-sicherheit',
    state: advisories ? (critical.length ? 'notice' : 'ok') : 'unknown',
    text: advisories
      ? `${critical.length ? count(critical.length, 'kritische Meldung', 'kritische Meldungen') : 'Keine kritische Meldung'} in 24 Stunden${attacked ? `, ${count(attacked, 'neue Lücke wird', 'neue Lücken werden')} schon ausgenutzt` : ''}`
      : 'Das BSI ist gerade nicht abrufbar',
    updatedAt: at('security'),
  })

  const states: Record<string, number> = {}
  for (const warning of warnings) for (const code of warning.states) states[code] = Math.max(states[code] ?? 0, warning.severity)

  incidents.sort(
    (left, right) =>
      right.severity - left.severity ||
      Number(right.area !== 'weather' && right.area !== 'flood') - Number(left.area !== 'weather' && left.area !== 'flood') ||
      (right.startsAt ?? 0) - (left.startsAt ?? 0),
  )

  const vital = areas.filter((area) => area.critical)
  const troubled = vital.filter((area) => area.state === 'problem')
  const watched = vital.filter((area) => area.state === 'notice')
  const blind = vital.filter((area) => area.state === 'unknown')
  const names = (list: Area[]) =>
    list
      .map((area) => briefly[area.id] ?? area.name)
      .join(', ')
      .replace(/, ([^,]+)$/, ' und $1')
  const missing = areas.filter((area) => area.state === 'unknown')
  const asked = hub.list().some((source) => source.checkedAt !== null)
  const opening =
    blind.length > 2
      ? 'Über die kritische Infrastruktur lässt sich gerade wenig sagen'
      : blind.length
        ? 'Soweit bekannt läuft die kritische Infrastruktur'
        : 'Kritische Infrastruktur läuft'
  const known = troubled.length
    ? `Größere Störung: ${names(troubled)}.`
    : watched.length
      ? `${opening}, einzelne Meldungen bei ${names(watched)}.`
      : blind.length > 2
        ? `${opening}.`
        : 'Bei der kritischen Infrastruktur sind keine Ausfälle bekannt.'
  const summary = !missing.length
    ? known
    : blind.length === vital.length
      ? asked
        ? 'Die Quellen antworten gerade nicht. Diese Seite kann im Moment nichts zur Lage sagen.'
        : 'Die Quellen werden gerade abgefragt.'
      : `${known} ${missing.length > 5 ? `Für ${missing.length} von ${areas.length} Bereichen fehlen Daten.` : `Keine Daten zu ${names(missing)}.`}`

  const inflation = hub.get<Economy>('economy')?.inflation.at(-1)
  return {
    state: worst(vital.map((area) => area.state)),
    summary,
    figures: {
      load: power ? { megawatts: power.loadMegawatts, utilization: power.utilization } : null,
      e10: fresh<Fuel>('fuel')?.averages.find((entry) => entry.type === 'e10')?.mean ?? null,
      gas: gas ? { percent: gas.percent, terawattHours: gas.terawattHours } : null,
      beds: hospitals ? { free: hospitals.total.free, share: freeShare! } : null,
      reachable: measuring ? { online, total: measuring.length } : null,
      air: air ? { good: good / air.stations.length, stations: air.stations.length } : null,
      inflation: inflation ?? null,
    },
    areas,
    incidents,
    states,
    warnings: usable('warnings') ? warnings.length : null,
    missing: missing.map((area) => area.name),
    demo: config.demo,
    operator: { imprint: config.imprint || null, contact: config.contact || null },
  }
}
