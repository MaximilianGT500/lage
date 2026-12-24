import { CircleCheck, WifiOff } from 'lucide-react'
import type { Health, Network, Platform, Service, Warning } from '../../shared/types.ts'
import { useData } from '../lib/data.ts'
import { cn } from '../lib/cn.ts'
import { count, fullDate, number, relative } from '../lib/format.ts'
import { useTitle } from '../lib/hooks.ts'
import { href } from '../lib/route.ts'
import { Badge } from '../ui/badge.tsx'
import { Block } from '../ui/chart.tsx'
import { Time } from '../ui/marks.tsx'
import { Page } from '../ui/shell.tsx'
import { Notice } from '../ui/state.tsx'
import { SeverityIcon, StateIcon, stateWords } from './marks.tsx'
import { External, Gate, Origin, RowsLoading, Stale, Table } from './parts.tsx'
import { regionOf, sectorNames } from './warnings-page.tsx'

interface Services {
  offline: boolean
  services: Service[]
  health: Health | null
  network: Network | null
}

const uptime = new Intl.NumberFormat('de-DE', { style: 'percent', maximumFractionDigits: 1 })

export function UptimeBar({ hours, uptime: total }: { hours: (number | null)[]; uptime: number | null }) {
  const failed = hours.filter((value) => value !== null && value < 1).length
  return (
    <span
      role="img"
      aria-label={
        total === null
          ? 'Noch keine Messwerte'
          : `Letzte 24 Stunden: ${uptime.format(total)} erreichbar, ${failed ? `Aussetzer in ${count(failed, 'Stunde', 'Stunden')}` : 'ohne Aussetzer'}`
      }
      className="flex h-5 items-end gap-[2px]"
    >
      {hours.map((value, index) => (
        <span
          key={index}
          className={cn(
            'w-1 rounded-[2px]',
            value === null ? 'h-1 bg-line-strong' : value >= 0.999 ? 'h-5 bg-line-hover' : value >= 0.5 ? 'h-5 bg-amber' : 'h-5 bg-red',
          )}
        />
      ))}
    </span>
  )
}

const ServiceRow = ({ service }: { service: Service }) => (
  <li className="flex min-h-15 items-center gap-4 border-b py-2">
    <StateIcon state={service.state} named />
    <span className="min-w-0 flex-1">
      <span className="block truncate text-sm font-medium">{service.name}</span>
      <span className="block truncate text-xs text-dim">
        {service.downSince
          ? `${service.state === 'notice' ? 'Antwortet gerade nicht, wir prüfen erneut' : `Nicht erreichbar seit ${relative(service.downSince).replace(/^vor /, '')}`}`
          : service.group}
      </span>
    </span>
    <span className="hidden md:block">
      <UptimeBar hours={service.hours} uptime={service.uptime} />
    </span>
    <span className="w-16 text-right text-sm text-dim tabular-nums">{service.uptime === null ? '–' : uptime.format(service.uptime)}</span>
    <span className="hidden w-20 text-right text-sm text-dim tabular-nums md:block">
      {service.latency === null ? '–' : `${number(service.latency)} ms`}
    </span>
  </li>
)

export function OutagesPage() {
  useTitle('Ausfälle')
  const { data, answer, error, reload } = useData<Services>('/data/services')
  const warnings = useData<Warning[]>('/data/warnings')
  const platforms = useData<Platform[]>('/data/platforms')
  const reports = (warnings.data ?? []).filter((warning) => warning.sector && !warning.allClear)
  return (
    <Page title="Ausfälle" description="Amtliche Meldungen zur Versorgung und unsere eigene Messung, ob wichtige Dienste erreichbar sind.">
      <Stale answer={answer} />
      <div className="flex flex-col gap-10">
        <Block title="Strom, Wasser, Notruf und Wärme" hint={warnings.data ? number(reports.length) : undefined}>
          <Gate data={warnings.data} error={warnings.error} reload={warnings.reload} loading={<RowsLoading rows={2} />}>
            {() =>
              reports.length ? (
                <ul className="-mt-2">
                  {reports.map((warning) => (
                    <li key={warning.id} className="border-b last:border-0">
                      <a
                        href={href(`/warnungen/${encodeURIComponent(warning.id)}`)}
                        className="-mx-2 flex min-h-15 items-center gap-4 rounded-md px-2 py-2 hover:bg-hover"
                      >
                        <SeverityIcon severity={warning.severity} named />
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-sm font-medium">{warning.title}</span>
                          <span className="block truncate text-xs text-dim">
                            {[warning.area, regionOf(warning)].filter(Boolean).join(', ')}
                          </span>
                        </span>
                        <Badge tone="amber" className="max-sm:hidden">
                          {sectorNames[warning.sector!]}
                        </Badge>
                        <Time value={warning.startsAt} className="w-14 text-right text-xs text-faint" />
                      </a>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="flex items-center gap-2 py-3 text-sm text-dim">
                  <CircleCheck className="size-4 text-green" /> Keine amtliche Meldung zu Ausfällen.
                </p>
              )
            }
          </Gate>
          <p className="mt-3 max-w-[75ch] text-xs text-pretty text-faint">
            Hier steht nur, wovor Behörden warnen. Kleinere Stromausfälle melden die Netzbetreiber auf{' '}
            <External href="https://störungsauskunft.de">störungsauskunft.de</External>, eine freie Schnittstelle dafür gibt es nicht.
          </p>
        </Block>

        <Gate data={data} error={error} reload={reload} loading={<RowsLoading rows={8} />}>
          {({ offline, services, health, network }) => (
            <>
              <Block title="Erreichbarkeit" hint="letzte 24 Stunden">
                {offline ? (
                  <Notice tone="warning" icon={<WifiOff />} title="Unser Server hat gerade selbst keine Verbindung">
                    Solange das so ist, sagen die Messwerte nichts über die Dienste aus.
                  </Notice>
                ) : (
                  <Table
                    head={
                      <>
                        <span className="flex-1 pl-8">{count(services.length, 'Dienst', 'Dienste')}</span>
                        <span className="w-[142px]">Je Stunde</span>
                        <span className="w-16 text-right">Erreichbar</span>
                        <span className="w-20 text-right">Antwortzeit</span>
                      </>
                    }
                  >
                    {services.map((service) => (
                      <ServiceRow key={service.id} service={service} />
                    ))}
                  </Table>
                )}
                <p className="mt-3 max-w-[75ch] text-xs text-pretty text-faint">
                  Gemessen alle zwei Minuten von einem einzigen Server aus. Eine rote Stunde heißt, dass die Website des Anbieters nicht
                  geantwortet hat, nicht zwingend, dass sein Netz gestört war.
                </p>
              </Block>

              <div className="grid grid-cols-1 gap-10 lg:grid-cols-2">
                <Block title="Online-Dienste">
                  <Gate small data={platforms.data} error={platforms.error} reload={platforms.reload} loading={<RowsLoading rows={7} />}>
                    {(rows) => (
                      <ul className="-mt-2">
                        {rows.map((platform) => (
                          <li key={platform.id} className="border-b last:border-0">
                            <a
                              href={platform.url}
                              target="_blank"
                              rel="noreferrer"
                              className="-mx-2 flex min-h-11 items-center gap-3 rounded-md px-2 text-sm hover:bg-hover"
                            >
                              <StateIcon state={platform.state} named />
                              <span className="min-w-0 flex-1 truncate">{platform.name}</span>
                              <span className={cn('truncate', platform.state === 'ok' ? 'text-faint' : 'text-fg')}>{platform.text}</span>
                            </a>
                          </li>
                        ))}
                      </ul>
                    )}
                  </Gate>
                  <p className="mt-3 text-xs text-faint">Angaben der Anbieter auf ihren Statusseiten.</p>
                </Block>
                <Block title="Gesundheitswesen">
                  {health ? (
                    <ul className="-mt-2">
                      {health.services.map((service) => (
                        <li key={service.id} className="flex min-h-11 items-center gap-3 border-b text-sm last:border-0">
                          <StateIcon state={service.state} named />
                          <span className="min-w-0 flex-1 truncate">{service.name}</span>
                          <span className={cn('truncate', service.state === 'ok' ? 'text-faint' : 'text-fg')}>{service.detail}</span>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="py-3 text-sm text-dim">Die gematik ist gerade nicht abrufbar.</p>
                  )}
                  <p className="mt-3 text-xs text-faint">
                    Quelle: <External href="https://fachportal.gematik.de/ti-status">gematik, TI-Lage</External>
                  </p>
                </Block>
                <Block title="Internet landesweit" className="lg:col-span-2">
                  <p className="flex items-center gap-3 text-sm">
                    <StateIcon state={network?.state ?? 'unknown'} />
                    {network ? stateWords[network.state] : 'IODA ist gerade nicht abrufbar.'}
                  </p>
                  {network && network.alerts.length > 0 && (
                    <ul className="mt-3 border-t">
                      {network.alerts.slice(0, 5).map((alert) => (
                        <li
                          key={`${alert.signal}-${alert.startedAt}`}
                          className="flex min-h-11 items-center justify-between gap-3 border-b text-sm"
                        >
                          <span className="truncate text-dim">{alert.signal}</span>
                          <span className="text-xs text-faint" title={fullDate(alert.startedAt)}>
                            <Time value={alert.startedAt} />
                            {alert.endedAt ? (
                              <>
                                {' '}
                                bis <Time value={alert.endedAt} />
                              </>
                            ) : (
                              ', dauert an'
                            )}
                          </span>
                        </li>
                      ))}
                    </ul>
                  )}
                  <p className="mt-3 text-xs text-pretty text-faint">
                    Großflächige Ausfälle misst{' '}
                    <External href="https://ioda.inetintel.cc.gatech.edu/country/DE">IODA, Georgia Tech</External>. Störungen in einzelnen
                    Städten fallen dort nicht auf.
                  </p>
                </Block>
              </div>
            </>
          )}
        </Gate>
      </div>
      <Origin answer={answer} />
    </Page>
  )
}
