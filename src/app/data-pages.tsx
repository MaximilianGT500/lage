import { useState } from 'react'
import type { Advisory, Exploited, Gauge, Quake, Radiation, Roadwork, SpaceWeather, TrafficItem, WaterState } from '../../shared/types.ts'
import { useData } from '../lib/data.ts'
import { cn } from '../lib/cn.ts'
import { count, dayOnly, hourLabel, number, oneDecimal, signed } from '../lib/format.ts'
import { useTitle } from '../lib/hooks.ts'
import { go, href } from '../lib/route.ts'
import { Badge, type Tone } from '../ui/badge.tsx'
import { Button } from '../ui/button.tsx'
import { Bars, Block, Figure, Figures, Trend } from '../ui/chart.tsx'
import { Segmented } from '../ui/controls.tsx'
import { SearchInput } from '../ui/field.tsx'
import { Time } from '../ui/marks.tsx'
import { Page } from '../ui/shell.tsx'
import { Empty } from '../ui/state.tsx'
import { matches, PAGE, Rest, useSearch } from './list.tsx'
import { GaugeOutline, SeverityIcon, StateIcon } from './marks.tsx'
import { External, Gate, Origin, RowsLoading, Stale, Table } from './parts.tsx'

const long = new Intl.NumberFormat('de-DE', { maximumFractionDigits: 1 })
const nearDay = new Intl.DateTimeFormat('de-DE', { day: 'numeric', month: 'short' })
const farDay = new Intl.DateTimeFormat('de-DE', { day: 'numeric', month: 'short', year: 'numeric' })
const until = (at: number | null) => (at === null ? 'Offen' : (at - Date.now() < 300 * 86_400_000 ? nearDay : farDay).format(at))

function Roadworks({ text, road }: { text: string; road: string | null }) {
  const { data, answer, error, reload } = useData<Roadwork[]>('/data/roadworks')
  const [limit, setLimit] = useState(PAGE)
  return (
    <>
      <Stale answer={answer} />
      <Gate data={data} error={error} reload={reload} loading={<RowsLoading rows={10} />}>
        {(items) => {
          const rows = items.filter((item) =>
            road ? item.road.toUpperCase() === road : matches(text, item.road, item.title, item.direction),
          )
          return rows.length ? (
            <>
              <Table
                head={
                  <>
                    <span className="flex-1">{count(rows.length, 'Baustelle', 'Baustellen')}</span>
                    <span className="w-20 text-right">Länge</span>
                    <span className="w-24 text-right">Tempo</span>
                    <span className="w-24 text-right">Durchfahrt</span>
                    <span className="w-28 text-right">Bis</span>
                  </>
                }
              >
                {rows.slice(0, limit).map((item) => (
                  <li key={`${item.id}${item.direction}`} className="flex min-h-15 items-center gap-4 border-b py-2">
                    <span className="w-9 shrink-0 text-sm font-medium tabular-nums md:w-14">{item.road}</span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm">{item.title}</span>
                      <span className="block truncate text-xs text-dim">{item.direction}</span>
                    </span>
                    <span className="hidden w-20 text-right text-sm text-dim tabular-nums md:block">
                      {item.kilometers === null ? '–' : `${long.format(item.kilometers)} km`}
                    </span>
                    <span className="hidden w-24 text-right text-sm text-dim tabular-nums md:block">
                      {item.speed === null ? '–' : `${item.speed} km/h`}
                    </span>
                    <span className="hidden w-24 text-right text-sm text-dim tabular-nums md:block">
                      {item.width === null ? '–' : `${long.format(item.width)} m`}
                    </span>
                    <span className="shrink-0 text-right text-xs text-faint tabular-nums md:w-28">
                      <span className="md:hidden">bis </span>
                      {until(item.endsAt)}
                    </span>
                  </li>
                ))}
              </Table>
              <Rest total={rows.length} limit={limit} onMore={() => setLimit(limit + PAGE)} />
            </>
          ) : (
            <Empty
              className="border-t"
              icon={<GaugeOutline />}
              title="Keine Baustelle"
              body={text ? `Zu „${text}“ ist gerade keine Baustelle eingetragen.` : 'Gerade ist keine Baustelle eingetragen.'}
            />
          )
        }}
      </Gate>
      <Origin answer={answer}>Lange Baustellen und solche von wenigen Stunden, soweit sie schon laufen.</Origin>
    </>
  )
}

export function TrafficPage() {
  useTitle('Autobahnen')
  const { params, text, search, set } = useSearch('/verkehr')
  const { data, answer, error, reload } = useData<TrafficItem[]>('/data/traffic')
  const [limit, setLimit] = useState(PAGE)
  const view = params.ansicht === 'meldungen' ? 'all' : params.ansicht === 'baustellen' ? 'works' : 'blocked'
  const road = /^a\s*\d+$/i.test(text.trim()) ? text.replace(/\s/g, '').toUpperCase() : null
  return (
    <Page title="Autobahnen" description="Sperrungen, Verkehrsmeldungen und Baustellen der Autobahn GmbH.">
      <Stale answer={answer} />
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <SearchInput
          value={text}
          onChange={search}
          placeholder="A4, Köln oder Dreieck"
          aria-label="Meldungen durchsuchen"
          className="w-full sm:w-72"
        />
        <Segmented
          label="Ansicht"
          className="sm:ml-auto"
          value={view}
          onChange={(next) => set({ ansicht: next === 'all' ? 'meldungen' : next === 'works' ? 'baustellen' : undefined })}
          options={[
            { value: 'blocked', label: 'Vollsperrungen' },
            { value: 'all', label: 'Alle Meldungen' },
            { value: 'works', label: 'Baustellen' },
          ]}
        />
      </div>
      {view === 'works' ? (
        <Roadworks text={text} road={road} />
      ) : (
        <>
          <Gate data={data} error={error} reload={reload} loading={<RowsLoading rows={10} />}>
            {(items) => {
              const rows = items.filter(
                (item) =>
                  (view === 'all' || item.blocked) &&
                  (road ? item.road.toUpperCase() === road : matches(text, item.road, item.title, item.direction)),
              )
              return rows.length ? (
                <>
                  <Table
                    head={
                      <>
                        <span className="flex-1">{count(rows.length, 'Eintrag', 'Einträge')}</span>
                        <span className="w-72">Einzelheiten</span>
                        <span className="w-16 text-right">Seit</span>
                      </>
                    }
                  >
                    {rows.slice(0, limit).map((item) => (
                      <li key={item.id} className="flex min-h-15 items-center gap-4 border-b py-2">
                        <span className="w-9 shrink-0 text-sm font-medium tabular-nums md:w-14">{item.road}</span>
                        <span className="min-w-0 flex-1">
                          <span className="flex min-w-0 items-center gap-2 text-sm">
                            <span className="truncate">{item.title}</span>
                            {item.blocked && <Badge tone="red">Gesperrt</Badge>}
                          </span>
                          <span className="block truncate text-xs text-dim">{item.direction}</span>
                          <span className="block truncate text-xs text-faint md:hidden">{item.details.at(-1)}</span>
                        </span>
                        <span className="hidden w-72 truncate text-sm text-dim md:block" title={item.details.join('\n')}>
                          {item.details.find((line) => /^ende/i.test(line)) ?? item.details[0]}
                        </span>
                        <span className="shrink-0 text-right text-xs text-faint md:w-16">
                          {item.startsAt ? <Time value={item.startsAt} /> : ''}
                        </span>
                      </li>
                    ))}
                  </Table>
                  <Rest total={rows.length} limit={limit} onMore={() => setLimit(limit + PAGE)} />
                </>
              ) : (
                <Empty
                  className="border-t"
                  icon={<GaugeOutline />}
                  title={text ? 'Keine Treffer' : view === 'blocked' ? 'Keine Vollsperrung' : 'Keine Meldungen'}
                  body={text ? `Zu „${text}“ gibt es in dieser Ansicht nichts.` : 'Neue Meldungen erscheinen hier von selbst.'}
                  action={view !== 'all' && <Button onClick={() => set({ ansicht: 'meldungen' })}>Alle Meldungen zeigen</Button>}
                />
              )
            }}
          </Gate>
          <Origin answer={answer} />
        </>
      )}
    </Page>
  )
}

const waterStates: Record<WaterState, { label: string; tone: Tone }> = {
  extreme: { label: 'Sehr hoch', tone: 'red' },
  high: { label: 'Hoch', tone: 'amber' },
  normal: { label: 'Normal', tone: 'gray' },
  low: { label: 'Niedrig', tone: 'blue' },
  unknown: { label: 'Ohne Einordnung', tone: 'gray' },
}
const waterOrder: WaterState[] = ['extreme', 'high', 'low', 'normal', 'unknown']

export function WaterPage() {
  useTitle('Pegel')
  const { params, text, search, set } = useSearch('/pegel')
  const { data, answer, error, reload } = useData<Gauge[]>('/data/water')
  const [limit, setLimit] = useState(PAGE)
  const view = params.ansicht === 'hoch' ? 'high' : params.ansicht === 'niedrig' ? 'low' : 'all'
  return (
    <Page
      title="Pegel"
      description="Wasserstände an Flüssen, Kanälen und Küste. „Hoch“ liegt über dem mittleren Hochwasser, ab „Sehr hoch“ ruht meist die Schifffahrt."
    >
      <Stale answer={answer} />
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <SearchInput
          value={text}
          onChange={search}
          placeholder="Gewässer oder Ort"
          aria-label="Pegel durchsuchen"
          className="w-full sm:w-72"
        />
        <Segmented
          label="Ansicht"
          className="sm:ml-auto"
          value={view}
          onChange={(next) => set({ ansicht: next === 'high' ? 'hoch' : next === 'low' ? 'niedrig' : undefined })}
          options={[
            { value: 'all', label: 'Alle' },
            { value: 'high', label: 'Hoch' },
            { value: 'low', label: 'Niedrig' },
          ]}
        />
      </div>
      <Gate data={data} error={error} reload={reload} loading={<RowsLoading rows={10} />}>
        {(gauges) => {
          const rows = gauges
            .filter(
              (gauge) =>
                (view === 'all' || (view === 'high' ? gauge.state === 'high' || gauge.state === 'extreme' : gauge.state === 'low')) &&
                matches(text, gauge.name, gauge.water),
            )
            .toSorted(
              (left, right) =>
                waterOrder.indexOf(left.state) - waterOrder.indexOf(right.state) ||
                left.water.localeCompare(right.water, 'de') ||
                left.name.localeCompare(right.name, 'de'),
            )
          return rows.length ? (
            <>
              <Table
                head={
                  <>
                    <span className="flex-1">{count(rows.length, 'Pegel', 'Pegel')}</span>
                    <span className="w-48">Einordnung</span>
                    <span className="w-24 text-right">Wasserstand</span>
                    <span className="w-28 text-right">Seit gestern</span>
                    <span className="w-20 text-right">Gemessen</span>
                  </>
                }
              >
                {rows.slice(0, limit).map((gauge) => (
                  <li key={gauge.id} className="flex min-h-15 items-center gap-4 border-b py-2">
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-medium">{gauge.name}</span>
                      <span className="block truncate text-xs text-dim">
                        {gauge.water}
                        {gauge.change !== null && (
                          <span className="md:hidden">
                            , {signed(gauge.change)} {gauge.unit} seit gestern
                          </span>
                        )}
                      </span>
                    </span>
                    <span className="flex md:w-48">
                      {gauge.state === 'normal' || gauge.state === 'unknown' ? (
                        <span className="text-sm text-faint max-md:hidden">{waterStates[gauge.state].label}</span>
                      ) : (
                        <Badge tone={waterStates[gauge.state].tone}>{waterStates[gauge.state].label}</Badge>
                      )}
                    </span>
                    <span className="w-20 shrink-0 text-right text-sm tabular-nums md:w-24">
                      {number(gauge.value)} {gauge.unit}
                    </span>
                    <span className="hidden w-28 text-right text-sm text-dim tabular-nums md:block">
                      {gauge.change === null ? '–' : `${signed(gauge.change)} ${gauge.unit}`}
                    </span>
                    <Time value={gauge.measuredAt} className="hidden w-20 text-right text-xs text-faint md:block" />
                  </li>
                ))}
              </Table>
              <Rest total={rows.length} limit={limit} onMore={() => setLimit(limit + PAGE)} />
            </>
          ) : (
            <Empty
              className="border-t"
              icon={<GaugeOutline />}
              title={text ? 'Keine Treffer' : view === 'high' ? 'Kein Pegel ist hoch' : 'Kein Pegel ist niedrig'}
              body={
                text
                  ? `Zu „${text}“ gibt es hier keinen Pegel. Erfasst sind nur Bundeswasserstraßen.`
                  : 'Alle Wasserstände liegen im üblichen Bereich.'
              }
              action={
                <Button
                  onClick={() => {
                    search('')
                    go('/pegel', true)
                  }}
                >
                  Alle Pegel zeigen
                </Button>
              }
            />
          )
        }}
      </Gate>
      <Origin answer={answer}>Kleinere Flüsse messen die Bundesländer selbst, sie fehlen hier.</Origin>
    </Page>
  )
}

const FEW = 6
const titleOf = ({ vendor, product }: Exploited) =>
  product.toLowerCase().startsWith(vendor.toLowerCase()) ? product : `${vendor} ${product}`

function Attacked() {
  const { data, error, reload } = useData<Exploited[]>('/data/exploited')
  const [limit, setLimit] = useState(FEW)
  return (
    <Block title="Wird gerade ausgenutzt" hint={data ? 'letzte 60 Tage' : undefined}>
      <Gate small data={data} error={error} reload={reload} loading={<RowsLoading rows={FEW} />}>
        {(rows) => (
          <>
            <Table
              head={
                <>
                  <span className="flex-1">{count(rows.length, 'Lücke', 'Lücken')}</span>
                  <span className="w-28">Erpressung</span>
                  <span className="w-40">Kennung</span>
                  <span className="w-16 text-right">Seit</span>
                </>
              }
            >
              {rows.slice(0, limit).map((entry) => (
                <li key={entry.id} className="border-b">
                  <a
                    href={entry.url}
                    target="_blank"
                    rel="noreferrer"
                    className="-mx-2 flex min-h-15 items-center gap-4 rounded-md px-2 py-2 hover:bg-hover"
                  >
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-medium">{titleOf(entry)}</span>
                      <span className="block truncate text-xs text-dim" lang="en" title={entry.description}>
                        {entry.description}
                      </span>
                      {entry.ransomware && <span className="block truncate text-xs text-red md:hidden">Auch Erpresser nutzen sie.</span>}
                    </span>
                    <span className="hidden w-28 md:flex">
                      {entry.ransomware ? <Badge tone="red">Bekannt</Badge> : <span className="text-sm text-faint">Nicht bekannt</span>}
                    </span>
                    <span className="hidden w-40 truncate font-mono text-xs text-faint md:block">{entry.id}</span>
                    <span className="shrink-0 text-right text-xs text-faint tabular-nums md:w-16">{dayOnly(entry.addedAt)}</span>
                  </a>
                </li>
              ))}
            </Table>
            <Rest total={rows.length} limit={limit} step={20} onMore={() => setLimit(limit + 20)} />
          </>
        )}
      </Gate>
      <p className="mt-3 max-w-[75ch] text-xs text-pretty text-faint">
        Diese Lücken nutzen Angreifer nachweislich, sie gehören zuerst geschlossen.{' '}
        <span className="max-md:hidden">Unter Erpressung steht, ob auch Erpresser darunter sind. </span>Quelle:{' '}
        <External href="https://www.cisa.gov/known-exploited-vulnerabilities-catalog">CISA</External>, Beschreibungen auf Englisch.
      </p>
    </Block>
  )
}

export function SecurityPage() {
  useTitle('IT-Sicherheit')
  const { params, text, search, set } = useSearch('/it-sicherheit')
  const { data, answer, error, reload } = useData<Advisory[]>('/data/security')
  const [limit, setLimit] = useState(PAGE)
  const view = params.ansicht === 'kritisch' ? '4' : params.ansicht === 'alle' ? '1' : '3'
  const words = { 1: 'Niedrig', 2: 'Mittel', 3: 'Hoch', 4: 'Kritisch' } as const
  return (
    <Page title="IT-Sicherheit" description="Lücken, die gerade ausgenutzt werden, und neue Meldungen des CERT-Bund.">
      <Attacked />
      <h2 className="mt-10 border-t pt-5 text-base font-semibold tracking-tight">Neue Meldungen des CERT-Bund</h2>
      <Stale answer={answer} />
      <div className="mt-4 mb-3 flex flex-wrap items-center gap-2">
        <SearchInput
          value={text}
          onChange={search}
          placeholder="Produkt oder Hersteller"
          aria-label="Meldungen durchsuchen"
          className="w-full sm:w-72"
        />
        <Segmented
          label="Stufe"
          className="sm:ml-auto"
          value={view}
          onChange={(next) => set({ ansicht: next === '4' ? 'kritisch' : next === '1' ? 'alle' : undefined })}
          options={[
            { value: '4', label: 'Kritisch' },
            { value: '3', label: 'Ab hoch' },
            { value: '1', label: 'Alle' },
          ]}
        />
      </div>
      <Gate data={data} error={error} reload={reload} loading={<RowsLoading rows={10} />}>
        {(advisories) => {
          const rows = advisories.filter((advisory) => advisory.severity >= Number(view) && matches(text, advisory.title, advisory.id))
          return rows.length ? (
            <>
              <Table
                head={
                  <>
                    <span className="flex-1 pl-8">{count(rows.length, 'Meldung', 'Meldungen')}</span>
                    <span className="w-24">Stufe</span>
                    <span className="w-40">Kennung</span>
                    <span className="w-16 text-right">Datum</span>
                  </>
                }
              >
                {rows.slice(0, limit).map((advisory) => (
                  <li key={advisory.id} className="border-b">
                    <a
                      href={advisory.url}
                      target="_blank"
                      rel="noreferrer"
                      className="-mx-2 flex min-h-15 items-center gap-4 rounded-md px-2 py-2 hover:bg-hover"
                    >
                      <SeverityIcon severity={advisory.severity} />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-medium">{advisory.title}</span>
                        <span className="block truncate text-xs text-dim">{advisory.description}</span>
                      </span>
                      <span className="hidden w-24 text-sm text-dim md:block">{words[advisory.severity]}</span>
                      <span className="hidden w-40 truncate font-mono text-xs text-faint md:block">{advisory.id}</span>
                      <span className="shrink-0 text-right text-xs text-faint md:w-16">
                        <Time value={advisory.publishedAt} />
                        {advisory.updated && <span className="block">ergänzt</span>}
                      </span>
                    </a>
                  </li>
                ))}
              </Table>
              <Rest total={rows.length} limit={limit} onMore={() => setLimit(limit + PAGE)} />
            </>
          ) : (
            <Empty
              className="border-t"
              icon={<GaugeOutline />}
              title="Keine Meldung"
              body={text ? `Zu „${text}“ hat das CERT-Bund zuletzt nichts gemeldet.` : 'In dieser Stufe liegt zuletzt nichts vor.'}
              action={
                <Button
                  onClick={() => {
                    search('')
                    go(href('/it-sicherheit', { ansicht: 'alle' }), true)
                  }}
                >
                  Alle Meldungen zeigen
                </Button>
              }
            />
          )
        }}
      </Gate>
      <Origin answer={answer} />
    </Page>
  )
}

const weekday = new Intl.DateTimeFormat('de-DE', { weekday: 'short' })
const storm = (kp: number) => (kp >= 8 ? 'schwerer Sonnensturm' : kp >= 5 ? 'Sonnensturm' : kp >= 4 ? 'etwas unruhig' : 'ruhig')

function SpaceBlock() {
  const { data, answer, error, reload } = useData<SpaceWeather>('/data/space')
  return (
    <Block title="Sonnensturm" hint="Kp-Index, letzte 7 Tage">
      <Stale answer={answer} />
      <Gate small data={data} error={error} reload={reload} loading={<RowsLoading rows={3} />}>
        {(space) => (
          <>
            <p className="mb-4 flex items-center gap-3 text-sm">
              <StateIcon state={space.kp >= 8 ? 'problem' : space.kp >= 5 ? 'notice' : 'ok'} />
              <span>
                Gerade {oneDecimal(space.kp)}, {storm(space.kp)}.{' '}
                <span className="text-dim">Höchster Wert in 24 Stunden: {oneDecimal(space.highest)}.</span>
              </span>
            </p>
            <Trend
              filled
              points={space.points.map((point) => ({
                label: hourLabel(point.at),
                tick: new Date(point.at).getHours() < 3 ? weekday.format(point.at) : '',
                values: { kp: point.kp },
              }))}
              lines={[{ key: 'kp', label: 'Kp-Index', ink: 1 }]}
              format={(value) => (Number.isInteger(value) ? String(value) : oneDecimal(value))}
              summary={`Kp-Index zuletzt ${oneDecimal(space.kp)}`}
            />
            <p className="mt-2 max-w-[75ch] text-xs text-pretty text-faint">
              Die Skala reicht von 0 bis 9. Ab 5 kann der Empfang von GPS und Funk leiden, ab etwa 6 sind in klaren Nächten Polarlichter
              über Norddeutschland möglich. Ein Wert gilt für drei Stunden. Quelle:{' '}
              <External href="https://kp.gfz.de">GFZ Potsdam</External>.
            </p>
          </>
        )}
      </Gate>
    </Block>
  )
}

const dose = (value: number) => value.toLocaleString('de-DE', { minimumFractionDigits: 3, maximumFractionDigits: 3 })

export function NaturePage() {
  useTitle('Strahlung, Beben und Sonnensturm')
  const radiation = useData<Radiation>('/data/radiation')
  const quakes = useData<Quake[]>('/data/quakes')
  return (
    <Page title="Strahlung, Beben und Sonnensturm" description="Was Messnetze am Boden und das Magnetfeld der Erde gerade zeigen.">
      <Stale answer={radiation.answer} />
      <div className="flex flex-col gap-10">
        <Gate data={radiation.data} error={radiation.error} reload={radiation.reload}>
          {(data) => (
            <>
              <Figures>
                <Figure label="Typischer Wert" value={data.median} previous={null} format={dose} note="µSv/h, Median" empty="" />
                <Figure
                  label="Höchster Wert"
                  value={data.highest[0]?.value ?? null}
                  previous={null}
                  format={dose}
                  note={data.highest[0]?.name}
                  empty=""
                />
                <Figure
                  label="Auffällige Stellen"
                  value={data.raised.length}
                  previous={null}
                  format={number}
                  note="ab 0,3 µSv/h"
                  empty=""
                />
                <Figure
                  label="Messstellen"
                  value={data.active}
                  previous={null}
                  format={number}
                  note={`von ${number(data.stations)} liefern Werte`}
                  empty=""
                />
              </Figures>
              <Block title="Höchste Messwerte" hint="in nSv/h">
                <Bars
                  empty="Keine Messwerte."
                  rows={data.highest.map((station) => ({
                    key: station.id,
                    value: Math.round(station.value * 1000),
                    label: <span className="truncate">{station.name}</span>,
                  }))}
                />
                <p className="mt-3 max-w-[75ch] text-xs text-pretty text-faint">
                  In Deutschland sind je nach Höhe und Gestein 0,05 bis 0,18 µSv/h normal. Regen kann den Wert kurz auf etwa das Doppelte
                  heben. Stunde bis <Time value={data.measuredAt} />.
                </p>
              </Block>
            </>
          )}
        </Gate>
        <SpaceBlock />
        <Block title="Erdbeben" hint={quakes.data ? number(quakes.data.length) : undefined}>
          <Gate small data={quakes.data} error={quakes.error} reload={quakes.reload} loading={<RowsLoading rows={4} />}>
            {(rows) =>
              rows.length ? (
                <Table
                  head={
                    <>
                      <span className="w-20">Stärke</span>
                      <span className="flex-1">Gebiet</span>
                      <span className="w-20 text-right">Tiefe</span>
                      <span className="w-20 text-right">Zeit</span>
                    </>
                  }
                >
                  {rows.slice(0, 20).map((quake) => (
                    <li key={quake.id} className="flex min-h-11 items-center gap-4 border-b text-sm">
                      <span className={cn('w-8 font-medium tabular-nums md:w-20', quake.magnitude < 3 && 'text-dim')}>
                        {oneDecimal(quake.magnitude)}
                      </span>
                      <span className="min-w-0 flex-1 truncate">{quake.place}</span>
                      <span className="shrink-0 text-right text-dim tabular-nums md:w-20">{quake.depth} km</span>
                      <Time value={quake.at} className="w-16 text-right text-xs text-faint md:w-20" />
                    </li>
                  ))}
                </Table>
              ) : (
                <p className="py-6 text-sm text-dim">In den letzten 30 Tagen gab es kein messbares Beben.</p>
              )
            }
          </Gate>
          <p className="mt-3 text-xs text-pretty text-faint">
            Beben unter Stärke 3 spürt man kaum. Quelle: <External href="https://geofon.gfz.de">GEOFON, GFZ Potsdam</External>.
          </p>
        </Block>
      </div>
      <Origin answer={radiation.answer} />
    </Page>
  )
}
