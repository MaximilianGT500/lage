import { Resolver } from 'node:dns/promises'
import type { Health, Network, NetworkAlert, Service, State } from '../../shared/types.ts'
import { config } from '../config.ts'
import type { Source } from '../hub.ts'
import { loadJson, pool, request } from '../http.ts'
import type { Store } from '../store.ts'

const HOUR = 3_600_000

interface Target {
  id: string
  name: string
  group: string
  address: string
  kind?: 'dns'
}

export const targets: Target[] = [
  { id: 'denic', name: 'DENIC, alle .de-Adressen', group: 'Internet', address: 'a.nic.de', kind: 'dns' },
  { id: 'decix', name: 'DE-CIX, Internetknoten', group: 'Internet', address: 'https://www.de-cix.net/' },
  { id: 'telekom', name: 'Telekom', group: 'Telefon und Mobilfunk', address: 'https://www.telekom.de/' },
  { id: 'vodafone', name: 'Vodafone', group: 'Telefon und Mobilfunk', address: 'https://www.vodafone.de/' },
  { id: 'o2', name: 'O2 Telefónica', group: 'Telefon und Mobilfunk', address: 'https://www.o2online.de/' },
  { id: 'warnung', name: 'Warnportal des Bundes', group: 'Behörden', address: 'https://warnung.bund.de/' },
  { id: 'dwd', name: 'Deutscher Wetterdienst', group: 'Behörden', address: 'https://www.dwd.de/' },
  { id: 'elster', name: 'ELSTER', group: 'Behörden', address: 'https://www.elster.de/' },
  { id: 'bundid', name: 'BundID', group: 'Behörden', address: 'https://id.bund.de/' },
  { id: 'bahn', name: 'Deutsche Bahn', group: 'Verkehr', address: 'https://www.bahn.de/' },
  { id: 'sparkasse', name: 'Sparkasse', group: 'Banken', address: 'https://www.sparkasse.de/' },
  { id: 'bundesbank', name: 'Bundesbank', group: 'Banken', address: 'https://www.bundesbank.de/' },
]

async function askDns(host: string) {
  if (config.demo) return
  const resolver = new Resolver({ timeout: 5000, tries: 1 })
  const [address] = await resolver.resolve4(host)
  const direct = new Resolver({ timeout: 5000, tries: 1 })
  direct.setServers([address!])
  await direct.resolveNs('de')
}

async function measure(target: Target) {
  const start = performance.now()
  try {
    if (target.kind === 'dns') await askDns(target.address)
    else {
      const response = await request(target.address, { timeout: 10_000 })
      await response.body?.cancel()
      if (response.status >= 500) return null
    }
    return Math.max(1, Math.round(performance.now() - start))
  } catch {
    return null
  }
}

const probe = async (target: Target) =>
  (await measure(target)) ?? (await new Promise((done) => setTimeout(done, config.demo ? 0 : 3000)).then(() => measure(target)))

export function summarize(target: Target, latency: number | null, store: Store, previous: Service | undefined, now = Date.now()): Service {
  const series = `probe.${target.id}`
  store.add(series, now, latency ?? -1)
  const samples = store.read(series, now - 24 * HOUR)
  const hours = Array.from({ length: 24 }, (_, index) => {
    const from = now - (24 - index) * HOUR
    const slot = samples.filter((sample) => sample.at > from && sample.at <= from + HOUR)
    return slot.length ? slot.filter((sample) => sample.value >= 0).length / slot.length : null
  })
  const failing = latency === null ? (previous?.downSince ?? now) : null
  const lasting = failing !== null && previous?.downSince !== null && previous?.downSince !== undefined
  return {
    id: target.id,
    name: target.name,
    group: target.group,
    address: target.address,
    state: latency !== null ? 'ok' : lasting ? 'problem' : 'notice',
    latency,
    checkedAt: now,
    downSince: failing,
    uptime: samples.length ? samples.filter((sample) => sample.value >= 0).length / samples.length : null,
    hours,
  }
}

export interface ServiceData {
  offline: boolean
  services: Service[]
}

export const servicesSource = (store: Store): Source<ServiceData> => ({
  id: 'services',
  name: 'Eigene Messung',
  what: 'Erreichbarkeit wichtiger Dienste, gemessen von unserem Server',
  url: '/ausfaelle',
  license: 'Eigene Daten',
  every: 2 * 60_000,
  async load(previous) {
    const results = await pool(targets, 6, async (target) => ({ target, latency: await probe(target) }))
    const values = results.flatMap((result) => (result.status === 'fulfilled' ? [result.value] : []))
    if (values.every((value) => value.latency === null)) {
      return {
        offline: true,
        services:
          previous?.services ??
          targets.map((target): Service => ({
            ...target,
            state: 'unknown',
            latency: null,
            checkedAt: null,
            downSince: null,
            uptime: null,
            hours: Array.from({ length: 24 }, () => null),
          })),
      }
    }
    return {
      offline: false,
      services: values.map(({ target, latency }) =>
        summarize(
          target,
          latency,
          store,
          previous?.services.find((service) => service.id === target.id),
        ),
      ),
    }
  },
})

interface TiAnswer {
  timestamp: string
  appStatus: Record<
    string,
    {
      outage: string
      hasMaintenance: boolean
      hasSubComponentMaintenance?: boolean
      affectedFunctions?: { functionName?: string; name?: string }[]
    }
  >
}

const apps: [string, string][] = [
  ['erezept', 'E-Rezept'],
  ['epa', 'Elektronische Patientenakte'],
  ['kim', 'KIM, E-Mail für Praxen'],
  ['vsdm', 'Prüfung der Gesundheitskarte'],
  ['tianschluss', 'Anschluss der Praxen'],
  ['wanda', 'Weitere Anwendungen'],
  ['ogd', 'Gesundheitsämter'],
]

export function readHealth(answer: TiAnswer): Health {
  return {
    measuredAt: Date.parse(answer.timestamp) || Date.now(),
    services: apps.flatMap(([id, name]) => {
      const app = answer.appStatus[id]
      if (!app) return []
      const functions = (app.affectedFunctions ?? []).flatMap((entry) => entry.functionName ?? entry.name ?? [])
      const state: State = app.outage === 'none' ? (app.hasMaintenance ? 'notice' : 'ok') : app.outage === 'full' ? 'problem' : 'notice'
      const detail =
        app.outage === 'none'
          ? app.hasMaintenance
            ? 'Wartung'
            : 'Keine Störung'
          : app.outage === 'full'
            ? 'Ausgefallen'
            : 'Teilweise gestört'
      return [{ id, name, state, detail: functions.length ? `${detail}: ${functions.join(', ')}` : detail }]
    }),
  }
}

export const health: Source<Health> = {
  id: 'health',
  name: 'gematik, TI-Lage',
  what: 'E-Rezept, Patientenakte und Gesundheitskarte',
  url: 'https://fachportal.gematik.de/ti-status',
  license: 'Keine Angabe, Quelle nennen',
  every: 5 * 60_000,
  load: async () => readHealth(await loadJson<TiAnswer>('https://ti-lage.prod.ccs.gematik.solutions/lageapi/v2/tilage')),
}

interface IodaAnswer {
  data: { datasource: string; time: number; level: string }[]
}

const signals: Record<string, string> = { bgp: 'Erreichbare Netze (BGP)', 'ping-slash24': 'Antwortende Netze (Ping)' }

export function readNetwork({ data }: IodaAnswer, now = Date.now()): Network {
  const alerts: NetworkAlert[] = []
  for (const [source, signal] of Object.entries(signals)) {
    let open: NetworkAlert | null = null
    for (const entry of data.filter((item) => item.datasource === source).sort((left, right) => left.time - right.time)) {
      if (entry.level === 'critical') {
        if (open) continue
        open = { signal, startedAt: entry.time * 1000, endedAt: null }
        alerts.push(open)
      } else if (open && entry.level === 'normal') {
        open.endedAt = entry.time * 1000
        open = null
      }
    }
  }
  const running = alerts.filter((alert) => alert.endedAt === null && now - alert.startedAt < 24 * HOUR)
  return {
    state: running.length > 1 ? 'problem' : running.length ? 'notice' : 'ok',
    alerts: alerts.sort((left, right) => right.startedAt - left.startedAt),
  }
}

export const network: Source<Network> = {
  id: 'network',
  name: 'IODA, Georgia Tech',
  what: 'Großflächige Ausfälle des Internets in Deutschland',
  url: 'https://ioda.inetintel.cc.gatech.edu/country/DE',
  license: '© Georgia Tech Research Corporation',
  every: 5 * 60_000,
  async load() {
    const until = Math.floor(Date.now() / 1000)
    return readNetwork(
      await loadJson<IodaAnswer>(
        `https://api.ioda.inetintel.cc.gatech.edu/v2/outages/alerts?entityType=country&entityCode=DE&from=${until - 86_400}&until=${until}`,
      ),
    )
  },
}
