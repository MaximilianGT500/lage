import { useState } from 'react'
import { stateNames } from '../../shared/states.ts'
import type { Hospitals, Infections, Virus, WardLimit } from '../../shared/types.ts'
import { useData } from '../lib/data.ts'
import { cn } from '../lib/cn.ts'
import { count, date, dateText, number, oneDecimal, percent, signed, weekText } from '../lib/format.ts'
import { useTitle } from '../lib/hooks.ts'
import { Bars, Block, Figure, Figures, Trend } from '../ui/chart.tsx'
import { Segmented } from '../ui/controls.tsx'
import { Page } from '../ui/shell.tsx'
import { GermanyMap, shadesOf } from './map.tsx'
import { Fetched, Gate, Loading, Origin, RowsLoading, Stale, Table } from './parts.tsx'

const viruses: Record<Virus, string> = { covid: 'Corona', flu: 'Grippe', rsv: 'RSV' }
const shortWeek = (week: string) => `KW ${Number(week.slice(6))}`
const versus = (now: number, before: number | null) =>
  before === null ? undefined : now === before ? 'wie in der Vorwoche' : `${now > before ? 'mehr' : 'weniger'} als in der Vorwoche`
const thousands = (value: number) => (value < 10 ? oneDecimal(value) : number(Math.round(value)))

function Sewage({ sewage }: { sewage: Infections['sewage'] }) {
  const [picked, setPicked] = useState<Virus>('covid')
  const curve = sewage.find((entry) => entry.virus === picked) ?? sewage[0]
  if (!curve)
    return (
      <Block title="Viren im Abwasser">
        <p className="py-6 text-sm text-dim">Dazu liegen gerade keine Daten vor.</p>
      </Block>
    )
  const last = curve.points.at(-1)!
  return (
    <Block
      title="Viren im Abwasser"
      hint="in Tausend Genkopien je Liter"
      action={
        <Segmented
          label="Virus"
          value={curve.virus}
          onChange={setPicked}
          options={sewage.map((entry) => ({ value: entry.virus, label: viruses[entry.virus] }))}
        />
      }
    >
      <Trend
        filled
        points={curve.points.map((point) => ({
          label: date(point.at),
          tick: new Date(point.at).toLocaleDateString('de-DE', { month: 'short' }),
          values: { load: point.value / 1000 },
        }))}
        lines={[{ key: 'load', label: viruses[curve.virus], ink: 1 }]}
        format={thousands}
        summary={`${viruses[curve.virus]} zuletzt ${thousands(last.value / 1000)} Tausend Genkopien je Liter`}
      />
      <p className="mt-2 text-xs text-faint">Stand {date(last.at)}, geglättet.</p>
    </Block>
  )
}

const limits: Record<WardLimit, string> = {
  staff: 'fehlendes Personal',
  space: 'fehlender Platz',
  devices: 'fehlende Beatmungsgeräte',
  material: 'fehlendes Material',
}

function Wards({ beds }: { beds: Hospitals }) {
  const { wards, history, total, before, reserve, children } = beds
  const [reason] = wards?.reasons ?? []
  return (
    <div className="grid grid-cols-1 gap-10 lg:grid-cols-2">
      <Block title="Intensivbetten" hint={`letzte ${history.length} Tage`}>
        <Trend
          points={history.map((point) => ({
            label: date(point.at),
            tick: tickDay.format(point.at),
            values: { occupied: point.occupied / 1000, free: point.free / 1000 },
          }))}
          lines={[
            { key: 'occupied', label: 'Belegt', ink: 1 },
            { key: 'free', label: 'Frei', ink: 2 },
          ]}
          format={(value) => number(Math.round(value * 1000))}
          summary={`Belegt ${number(total.occupied)}, frei ${number(total.free)}`}
        />
        <p className="mt-2 text-xs text-pretty text-faint">
          Achse in Tausend, Betten für Erwachsene.{before !== null && ` Vor einer Woche waren ${number(before)} frei.`}
          {reserve !== null && ` Im Notfall kämen in sieben Tagen ${number(reserve)} dazu.`}
          {children && ` Für Kinder sind ${number(children.free)} von ${number(children.total)} frei.`}
        </p>
      </Block>
      <Block title="Betrieb der Intensivstationen" hint="nach eigener Angabe">
        {wards ? (
          <>
            <Bars
              empty="Keine Angaben."
              rows={[
                { key: 'regular', label: 'Regulär', value: wards.regular },
                { key: 'tight', label: 'Teils eingeschränkt', value: wards.tight },
                { key: 'limited', label: 'Eingeschränkt', value: wards.limited },
                { key: 'silent', label: 'Ohne Angabe', value: wards.silent },
              ].map((row) => ({ ...row, label: <span className="truncate">{row.label}</span> }))}
            />
            <p className="mt-3 text-sm text-pretty text-dim">
              Eingeschränkt heißt ausgelastet oder überlastet.
              {reason && ` Der häufigste Grund ist ${limits[reason.reason]}, das melden ${count(reason.count, 'Station', 'Stationen')}.`}
            </p>
          </>
        ) : (
          <p className="py-6 text-sm text-dim">Dazu liegen gerade keine Angaben vor.</p>
        )}
      </Block>
    </div>
  )
}

const tickDay = new Intl.DateTimeFormat('de-DE', { day: 'numeric', month: 'short', timeZone: 'UTC' })

export function HealthPage() {
  useTitle('Gesundheit')
  const hospitals = useData<Hospitals>('/data/hospitals')
  const infections = useData<Infections>('/data/infections')
  const [active, setActive] = useState<string | null>(null)
  const beds = hospitals.data
  const sick = infections.data
  const week = sick?.weeks.at(-1)
  const doctors = new Map(sick?.doctors?.states.map((entry) => [entry.state, entry]))
  const wards = new Map(beds?.states.map((entry) => [entry.state, entry]))
  const shown = active ? doctors.get(active) : null
  return (
    <Page
      title="Gesundheit"
      description="Freie Intensivbetten und wie viele Menschen gerade mit Husten, Schnupfen oder Grippe zu tun haben."
    >
      <Stale answer={hospitals.answer} />
      <Stale answer={infections.answer} />
      <div className="flex flex-col gap-10">
        {!beds && !sick && !hospitals.error && !infections.error ? (
          <Loading />
        ) : (
          <Figures>
            <Figure
              label="Intensivbetten frei"
              value={beds?.total.free ?? null}
              previous={null}
              format={number}
              note={beds ? `${percent(beds.total.free / beds.total.total)} von ${number(beds.total.total)}` : undefined}
              empty={hospitals.error?.message ?? 'Wird geladen'}
            />
            <Figure
              label="Atemwegsinfekte"
              value={week?.colds ?? null}
              previous={null}
              format={number}
              note="je 100.000 in einer Woche"
              empty={infections.error?.message ?? 'Wird geladen'}
            />
            <Figure
              label="Gemeldete Grippefälle"
              value={sick?.influenza?.cases ?? null}
              previous={null}
              format={number}
              note={sick?.influenza ? versus(sick.influenza.cases, sick.influenza.before) : undefined}
              empty={infections.error?.message ?? 'Dazu liegen gerade keine Daten vor'}
            />
            <Figure
              label="Schwere Infekte"
              value={sick?.clinics?.total ?? null}
              previous={null}
              format={oneDecimal}
              note="je 100.000 in Kliniken"
              empty={infections.error?.message ?? 'Dazu liegen gerade keine Daten vor'}
            />
          </Figures>
        )}
        <Gate data={sick} error={infections.error} reload={infections.reload} loading={<RowsLoading rows={5} />}>
          {(data) => (
            <>
              <Block title="Atemwegsinfekte" hint="je 100.000 Menschen und Woche">
                {data.weeks.length > 1 ? (
                  <Trend
                    points={data.weeks.map((entry) => ({
                      label: weekText(entry.week),
                      tick: shortWeek(entry.week),
                      values: {
                        colds: entry.colds === null ? null : entry.colds / 1000,
                        flu: entry.flu === null ? null : entry.flu / 1000,
                      },
                    }))}
                    lines={[
                      { key: 'colds', label: 'Alle Infekte', ink: 1 },
                      { key: 'flu', label: 'davon mit Fieber', ink: 2 },
                    ]}
                    format={(value) => number(Math.round(value * 1000))}
                    summary={`Atemwegsinfekte zuletzt ${number(data.weeks.at(-1)?.colds ?? 0)} je 100.000 Menschen`}
                  />
                ) : (
                  <p className="py-6 text-sm text-dim">Dazu liegen gerade keine Daten vor.</p>
                )}
                <p className="mt-2 max-w-[75ch] text-xs text-pretty text-faint">
                  Achse in Tausend. Geschätzt aus der Umfrage GrippeWeb, auch wer nicht zum Arzt geht, zählt mit.
                  {data.rank !== null && ` Zuletzt waren es mehr als in ${percent(data.rank)} der Wochen aus den letzten fünf Jahren.`}
                </p>
              </Block>
              <div className="grid grid-cols-1 gap-10 lg:grid-cols-2">
                <Sewage sewage={data.sewage} />
                <Block title="Schwere Infekte im Krankenhaus" hint="je 100.000">
                  {data.clinics ? (
                    <>
                      <Bars
                        empty="Keine Fälle."
                        format={oneDecimal}
                        rows={data.clinics.ages.map((age) => ({
                          key: age.label,
                          label: <span className="truncate">{age.label}</span>,
                          value: age.value,
                        }))}
                      />
                      <p className="mt-3 text-xs text-pretty text-faint">
                        Neu aufgenommen in {weekText(data.clinics.week)}
                        {data.clinics.before === null ? '' : `, insgesamt ${versus(data.clinics.total, data.clinics.before)}`}.
                      </p>
                    </>
                  ) : (
                    <p className="py-6 text-sm text-dim">Dazu liegen gerade keine Daten vor.</p>
                  )}
                </Block>
              </div>
            </>
          )}
        </Gate>
        {beds && <Wards beds={beds} />}
        <Block title="Nach Bundesland">
          <div className="grid grid-cols-1 gap-10 lg:grid-cols-[minmax(0,1fr)_18rem]">
            <Gate
              data={beds}
              error={hospitals.error}
              reload={hospitals.reload}
              loading={
                <div>
                  <RowsLoading rows={10} />
                </div>
              }
            >
              {() => (
                <div>
                  <Table
                    head={
                      <>
                        <span className="flex-1">Land</span>
                        <span className="w-32 text-right">Arztbesuche</span>
                        <span className="w-24 text-right">Zur Vorwoche</span>
                        <span className="w-24 text-right">Betten frei</span>
                        <span className="w-20 text-right">Belegt</span>
                      </>
                    }
                  >
                    {Object.entries(stateNames).map(([code, name]) => {
                      const visits = doctors.get(code)
                      const ward = wards.get(code)
                      return (
                        <li key={code} className="flex min-h-15 items-center gap-4 border-b py-2 text-sm tabular-nums md:min-h-11 md:py-0">
                          <span className="min-w-0 flex-1">
                            <span className="block truncate max-md:font-medium">{name}</span>
                            <span className="block truncate text-xs text-dim md:hidden">
                              {visits ? `${number(visits.value)} Arztbesuche` : 'Arztbesuche ohne Angabe'}
                            </span>
                          </span>
                          <span className="hidden w-32 text-right md:block">{visits ? number(visits.value) : '–'}</span>
                          <span className="hidden w-24 text-right text-dim md:block">
                            {visits?.before ? signed(visits.value - visits.before) : '–'}
                          </span>
                          <span className="shrink-0 text-right md:w-24">
                            {ward ? number(ward.free) : '–'}
                            <span className="md:hidden"> Betten frei</span>
                            <span className="block text-xs text-dim md:hidden">
                              {ward ? `${percent(ward.occupied / ward.total)} belegt` : 'Ohne Angabe'}
                            </span>
                          </span>
                          <span className="hidden w-20 text-right text-dim md:block">
                            {ward ? percent(ward.occupied / ward.total) : '–'}
                          </span>
                        </li>
                      )
                    })}
                  </Table>
                  <p className="mt-3 max-w-[75ch] text-xs text-pretty text-faint">
                    Arztbesuche wegen Atemwegsinfekten je 100.000 Menschen{sick?.doctors ? ` in ${weekText(sick.doctors.week)}` : ''}, die
                    letzte Woche ist vorläufig. Betten auf Intensivstationen für Erwachsene, Stand {beds && dateText(beds.day)}
                  </p>
                </div>
              )}
            </Gate>
            {doctors.size > 0 && (
              <div className="max-lg:order-first">
                <GermanyMap
                  label={`Karte der Arztbesuche wegen Atemwegsinfekten je 100.000 Menschen. ${[...doctors.values()].map((entry) => `${stateNames[entry.state]} ${number(entry.value)}`).join(', ')}.`}
                  shades={shadesOf(Object.fromEntries([...doctors].map(([code, entry]) => [code, entry.value])))}
                  onState={setActive}
                  className="mx-auto max-w-72"
                />
                <p className="mt-3 flex min-h-5 items-center justify-between gap-4 text-xs text-dim" role="status">
                  <span className={cn(shown && 'text-fg')}>{active && shown ? stateNames[active] : 'Arztbesuche'}</span>
                  {shown ? (
                    <span className="tabular-nums">{number(shown.value)} je 100.000</span>
                  ) : (
                    <span className="flex items-center gap-1.5" aria-hidden="true">
                      wenig
                      {[1, 2, 3, 4, 5, 6].map((step) => (
                        <span key={step} className="size-2.5 rounded-[2px]" style={{ background: `var(--color-heat-${step})` }} />
                      ))}
                      viel
                    </span>
                  )}
                </p>
              </div>
            )}
          </div>
        </Block>
      </div>
      <Origin answer={infections.answer}>
        Intensivbetten aus dem DIVI-Intensivregister,{' '}
        {hospitals.answer?.updatedAt ? <Fetched value={hospitals.answer.updatedAt} what="abgerufen" /> : 'gerade nicht abrufbar.'}
      </Origin>
    </Page>
  )
}
