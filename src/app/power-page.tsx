import { useState } from 'react'
import type { Frequency, Power, PowerHistory, PowerOutlook } from '../../shared/types.ts'
import { useData } from '../lib/data.ts'
import { cn } from '../lib/cn.ts'
import { centsPerKilowattHour, clockTime, dayLabel, gigawatts, hourLabel, hourOf, oneDecimal, percent } from '../lib/format.ts'
import { useTitle } from '../lib/hooks.ts'
import { Bars, Block, Figure, Figures, Trend, type Point } from '../ui/chart.tsx'
import { Segmented } from '../ui/controls.tsx'
import { Time } from '../ui/marks.tsx'
import { Page } from '../ui/shell.tsx'
import { StateIcon } from './marks.tsx'
import { Gate, Origin, Stale } from './parts.tsx'

type Span = '24' | '48' | '168'
const HOUR = 3_600_000
const weekday = new Intl.DateTimeFormat('de-DE', { weekday: 'short' })

const tick = (at: number, span: Span) => (span !== '168' ? hourOf(at) : new Date(at).getHours() < 3 ? weekday.format(at) : '')

function Ahead({ outlook, message }: { outlook: PowerOutlook | null; message: string | null }) {
  if (!outlook)
    return message ? (
      <Block title="Prognose">
        <p className="text-sm text-dim">{message}</p>
      </Block>
    ) : null
  const { hours, peak, zones, abroad } = outlook
  return (
    <>
      <Block title="Prognose" hint="in GW, bis morgen Abend">
        {hours.length > 1 ? (
          <>
            <Trend
              points={hours.map((point) => ({
                label: hourLabel(point.at),
                tick: hourOf(point.at),
                values: {
                  load: point.loadMegawatts === null ? null : point.loadMegawatts / 1000,
                  green: point.renewableMegawatts === null ? null : point.renewableMegawatts / 1000,
                },
              }))}
              format={(value) => (Number.isInteger(value) ? String(value) : oneDecimal(value))}
              summary={peak ? `Höchster erwarteter Verbrauch ${gigawatts(peak.megawatts)}` : 'Erwarteter Verbrauch'}
              lines={[
                { key: 'load', label: 'Erwarteter Verbrauch', ink: 1 },
                { key: 'green', label: 'Wind und Sonne', ink: 2 },
              ]}
            />
            {peak && (
              <p className="mt-3 text-sm text-pretty text-dim">
                Am meisten Strom wird {dayLabel(peak.at).replace(/^./, (letter) => letter.toLowerCase())} um {clockTime(peak.at)} Uhr
                gebraucht, erwartet werden {gigawatts(peak.megawatts)}.
                {hours.at(-1)?.renewableMegawatts === null && ' Für Wind und Sonne kommt die Prognose für morgen erst am Abend.'}
              </p>
            )}
          </>
        ) : (
          <p className="py-6 text-sm text-dim">Die Prognose liegt noch nicht vor.</p>
        )}
      </Block>
      <div className="grid grid-cols-1 gap-10 lg:grid-cols-2">
        <Block title="Verbrauch nach Regelzone">
          <Bars
            empty="Die Werte liegen noch nicht vor."
            format={gigawatts}
            rows={zones.map((zone) => ({
              key: zone.id,
              value: zone.megawatts,
              label: (
                <span className="truncate" title={zone.name}>
                  {zone.id}
                  <span className="max-sm:hidden">{zone.name.slice(zone.id.length)}</span>
                </span>
              ),
            }))}
          />
          <p className="mt-3 text-xs text-pretty text-faint">
            Vier Netzbetreiber teilen sich das Land und halten dort Verbrauch und Erzeugung im Gleichgewicht.
          </p>
        </Block>
        <Block title="Börsenpreis bei den Nachbarn" hint="diese Stunde, je kWh">
          {abroad.length > 1 ? (
            <ul className="-mt-2">
              {abroad.map((entry) => (
                <li
                  key={entry.country}
                  className={cn(
                    'flex min-h-9 items-center gap-4 border-b text-sm last:border-0',
                    entry.country !== 'Deutschland' && 'text-dim',
                  )}
                >
                  <span className="min-w-0 flex-1 truncate">{entry.country}</span>
                  <span className="text-right tabular-nums">{centsPerKilowattHour(entry.euroPerMegawattHour)}</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="py-6 text-sm text-dim">Die Preise liegen noch nicht vor.</p>
          )}
        </Block>
      </div>
    </>
  )
}

export function PowerPage() {
  useTitle('Strom')
  const [span, setSpan] = useState<Span>('48')
  const power = useData<Power & { frequency: Frequency | null }>('/data/power')
  const history = useData<PowerHistory>(`/data/power/history?hours=${span}`)
  const outlook = useData<PowerOutlook>('/data/outlook')

  const width = span === '168' ? 3 * HOUR : HOUR
  const slots = new Map<number, { load: number[]; green: number[] }>()
  for (const point of history.data?.load ?? []) {
    const at = Math.floor(point.at / width) * width
    const slot = slots.get(at) ?? { load: [], green: [] }
    if (point.loadMegawatts !== null) slot.load.push(point.loadMegawatts)
    if (point.renewableMegawatts !== null) slot.green.push(point.renewableMegawatts)
    slots.set(at, slot)
  }
  const mean = (values: number[]) => (values.length ? values.reduce((sum, value) => sum + value, 0) / values.length / 1000 : null)
  const load: Point[] = [...slots].map(([at, slot]) => ({
    label: hourLabel(at),
    tick: tick(at, span),
    values: { load: mean(slot.load), green: mean(slot.green) },
  }))
  const prices = (history.data?.prices ?? []).filter((point) => point.at >= Date.now() - 24 * HOUR)

  return (
    <Page
      title="Strom"
      description={
        power.data ? (
          <>
            Stand <Time value={power.data.measuredAt} />. Die Bundesnetzagentur veröffentlicht die Werte mit etwa einer Stunde Abstand.
          </>
        ) : (
          'Wie stark das Netz belastet ist und woher der Strom kommt.'
        )
      }
    >
      <Stale answer={power.answer} />
      <Gate data={power.data} error={power.error} reload={power.reload}>
        {(now) => (
          <div className="flex flex-col gap-10">
            <div>
              <Figures>
                <Figure
                  label="Verbrauch"
                  value={now.loadMegawatts}
                  previous={null}
                  format={gigawatts}
                  note={`Spitze ${gigawatts(now.weekPeakMegawatts)}`}
                  empty=""
                />
                <Figure
                  label="Auslastung"
                  value={now.utilization}
                  previous={null}
                  format={percent}
                  note="der Spitze aus 7 Tagen"
                  empty=""
                />
                <Figure
                  label="Erneuerbar"
                  value={now.generationMegawatts ? now.renewableShare : null}
                  previous={null}
                  format={percent}
                  note="der Erzeugung"
                  empty="Die Erzeugung liegt noch nicht vor"
                />
                <Figure
                  label="Börsenpreis"
                  value={now.price?.euroPerMegawattHour ?? null}
                  previous={null}
                  format={centsPerKilowattHour}
                  note={now.price ? 'je kWh, ohne Abgaben' : undefined}
                  empty="Für diese Stunde liegt kein Preis vor"
                />
              </Figures>
              <p className="mt-3 flex items-center gap-2 text-xs text-dim">
                {now.frequency ? (
                  <>
                    <StateIcon
                      state={
                        Math.abs(now.frequency.deviationMillihertz) >= 200
                          ? 'problem'
                          : Math.abs(now.frequency.deviationMillihertz) >= 100
                            ? 'notice'
                            : 'ok'
                      }
                    />
                    <span>
                      Netzfrequenz{' '}
                      <span className="text-fg tabular-nums">
                        {now.frequency.hertz.toLocaleString('de-DE', { minimumFractionDigits: 3 })} Hz
                      </span>
                      ,{' '}
                      {Math.abs(now.frequency.deviationMillihertz) < 100
                        ? 'im normalen Bereich um 50 Hz'
                        : `${Math.abs(now.frequency.deviationMillihertz)} mHz neben den üblichen 50 Hz`}
                      . Gemessen von Energy-Charts, Fraunhofer ISE.
                    </span>
                  </>
                ) : (
                  <>
                    <StateIcon state="unknown" />
                    Die Netzfrequenz ist gerade nicht abrufbar.
                  </>
                )}
              </p>
              {now.residualMegawatts !== null && (
                <p className="mt-1.5 pl-6 text-xs text-pretty text-dim">
                  Nach Abzug von Wind und Sonne bleiben <span className="text-fg tabular-nums">{gigawatts(now.residualMegawatts)}</span>,
                  die andere Kraftwerke, Speicher und Importe liefern.
                </p>
              )}
            </div>

            <Block
              title="Verbrauch und Erneuerbare"
              hint="in GW"
              action={
                <Segmented
                  label="Zeitraum"
                  value={span}
                  onChange={setSpan}
                  options={[
                    { value: '24', label: '24 Std.' },
                    { value: '48', label: '48 Std.' },
                    { value: '168', label: '7 Tage' },
                  ]}
                />
              }
            >
              <div className="min-h-68">
                {load.length > 0 && (
                  <Trend
                    points={load}
                    format={(value) => (Number.isInteger(value) ? String(value) : oneDecimal(value))}
                    summary={`Verbrauch zuletzt ${gigawatts(now.loadMegawatts)}`}
                    lines={[
                      { key: 'load', label: 'Verbrauch', ink: 1 },
                      { key: 'green', label: 'Erneuerbare', ink: 2 },
                    ]}
                  />
                )}
              </div>
            </Block>

            <div className="grid grid-cols-1 gap-10 lg:grid-cols-2">
              <Block title="Woher der Strom kommt" hint={gigawatts(now.generationMegawatts)}>
                <Bars
                  empty="Die Erzeugung liegt noch nicht vor."
                  format={(value) => gigawatts(value)}
                  rows={now.mix.map((entry) => ({
                    key: entry.key,
                    value: entry.megawatts,
                    label: <span className="truncate">{entry.label}</span>,
                  }))}
                />
              </Block>
              <Block title="Börsenpreis" hint="in ct je kWh">
                {prices.length > 1 ? (
                  <>
                    <Trend
                      filled
                      points={prices.map((point) => ({
                        label: hourLabel(point.at),
                        tick: hourOf(point.at),
                        values: { price: point.euroPerMegawattHour / 10 },
                      }))}
                      lines={[{ key: 'price', label: 'Preis', ink: 1 }]}
                      format={(value) => (Number.isInteger(value) ? String(value) : oneDecimal(value))}
                      summary="Börsenpreis je Stunde"
                    />
                    {now.cheapestHour && (
                      <p className="mt-3 text-sm text-pretty text-dim">
                        Am günstigsten wird es {dayLabel(now.cheapestHour.at).replace(/^./, (letter) => letter.toLowerCase())} um{' '}
                        {clockTime(now.cheapestHour.at)} Uhr mit {centsPerKilowattHour(now.cheapestHour.euroPerMegawattHour)}.
                      </p>
                    )}
                  </>
                ) : (
                  <p className="py-6 text-sm text-dim">Die Börsenpreise liegen noch nicht vor.</p>
                )}
              </Block>
            </div>
            <Ahead outlook={outlook.data} message={outlook.error?.message ?? null} />
          </div>
        )}
      </Gate>
      <Origin answer={power.answer}>Örtliche Stromausfälle sieht man in diesen Werten nicht, dafür gibt es die Seite Ausfälle.</Origin>
    </Page>
  )
}
