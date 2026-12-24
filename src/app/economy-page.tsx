import { useState } from 'react'
import type { Economy } from '../../shared/types.ts'
import { useData } from '../lib/data.ts'
import { dateText, month, rate, signed, signedRate } from '../lib/format.ts'
import { useTitle } from '../lib/hooks.ts'
import { Block, Figure, Figures, Trend } from '../ui/chart.tsx'
import { Segmented } from '../ui/controls.tsx'
import { Page } from '../ui/shell.tsx'
import { Gate, Origin, Stale } from './parts.tsx'

type Curve = 'inflation' | 'unemployment' | 'bonds'

const curves: Record<Curve, { label: string; short: string; text: string }> = {
  inflation: {
    label: 'Inflation',
    short: 'Inflation',
    text: 'Wie viel teurer das Leben im Vergleich zum selben Monat im Vorjahr ist. Gemessen nach dem europäischen HVPI, die Zahl des Statistischen Bundesamts weicht leicht ab.',
  },
  unemployment: {
    label: 'Arbeitslosenquote',
    short: 'Arbeitslose',
    text: 'Anteil der Menschen ohne Arbeit, die eine suchen. Europa zählt enger als die Bundesagentur für Arbeit, deshalb liegt die Quote niedriger als in den Nachrichten.',
  },
  bonds: {
    label: 'Zinsen für Bundesanleihen',
    short: 'Zinsen',
    text: 'Was der Bund für geliehenes Geld über zehn Jahre zahlt. Bauzinsen bewegen sich meist in dieselbe Richtung.',
  },
}

const fine = new Intl.NumberFormat('de-DE', { minimumFractionDigits: 4, maximumFractionDigits: 4 })
const coarse = new Intl.NumberFormat('de-DE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
const exchange = (value: number) => (value < 20 ? fine : coarse).format(value)
const tick = new Intl.DateTimeFormat('de-DE', { month: 'short', year: '2-digit', timeZone: 'UTC' })
const quarterText = (quarter: string) => `${quarter.slice(-1)}. Quartal ${quarter.slice(0, 4)}`

export function EconomyPage() {
  useTitle('Wirtschaft')
  const { data, answer, error, reload } = useData<Economy>('/data/economy')
  const [picked, setPicked] = useState<Curve>('inflation')
  return (
    <Page title="Wirtschaft" description="Preise, Arbeit, Wachstum und Wechselkurse, sobald Eurostat neue Zahlen hat.">
      <Stale answer={answer} />
      <Gate data={data} error={error} reload={reload}>
        {(economy) => {
          const inflation = economy.inflation.at(-1)
          const jobs = economy.unemployment.at(-1)
          const yearAgo = economy.unemployment.at(-13)
          const growth = economy.growth.at(-1)
          const dollar = economy.currencies?.list.find((entry) => entry.code === 'USD')
          const curve = economy[picked]
          return (
            <div className="flex flex-col gap-10">
              <Figures>
                <Figure
                  label="Inflation"
                  value={inflation?.value ?? null}
                  previous={null}
                  format={rate}
                  note={inflation && `im ${month(inflation.at)}`}
                  empty="Dazu liegen gerade keine Zahlen vor"
                />
                <Figure
                  label="Arbeitslosenquote"
                  value={jobs?.value ?? null}
                  previous={null}
                  format={rate}
                  note={
                    jobs &&
                    (yearAgo && yearAgo.value !== jobs.value
                      ? `${signed(jobs.value - yearAgo.value)} Punkte in einem Jahr`
                      : `im ${month(jobs.at)}`)
                  }
                  empty="Dazu liegen gerade keine Zahlen vor"
                />
                <Figure
                  label="Wirtschaftsleistung"
                  value={growth?.value ?? null}
                  previous={null}
                  format={signedRate}
                  note={growth && quarterText(growth.quarter)}
                  empty="Dazu liegen gerade keine Zahlen vor"
                />
                <Figure
                  label="1 Euro"
                  value={dollar?.value ?? null}
                  previous={null}
                  format={(value) => `${exchange(value)} $`}
                  note={economy.currencies ? `Kurs vom ${dateText(economy.currencies.day)}` : undefined}
                  empty="Dazu liegen gerade keine Kurse vor"
                />
              </Figures>
              <Block
                title={curves[picked].label}
                hint="in Prozent"
                action={
                  <Segmented
                    label="Kennzahl"
                    value={picked}
                    onChange={setPicked}
                    options={(Object.keys(curves) as Curve[]).map((key) => ({ value: key, label: curves[key].short }))}
                  />
                }
              >
                <div className="min-h-60">
                  {curve.length > 1 ? (
                    <Trend
                      points={curve.map((point) => ({
                        label: month(point.at),
                        tick: tick.format(point.at),
                        values: { value: point.value },
                      }))}
                      lines={[{ key: 'value', label: curves[picked].label, ink: 1 }]}
                      format={rate}
                      summary={`${curves[picked].label} zuletzt ${rate(curve.at(-1)!.value)}`}
                    />
                  ) : (
                    <p className="py-6 text-sm text-dim">Dazu liegen gerade keine Zahlen vor.</p>
                  )}
                </div>
                <p className="mt-2 max-w-[75ch] text-xs text-pretty text-faint">{curves[picked].text}</p>
              </Block>
              <div className="grid grid-cols-1 gap-10 lg:grid-cols-2">
                <Block title="Was teurer und billiger wurde" hint="in einem Jahr">
                  {economy.prices ? (
                    <>
                      <ul className="-mt-2">
                        {economy.prices.parts.map((part) => (
                          <li key={part.key} className="flex min-h-11 items-center gap-4 border-b text-sm last:border-0">
                            <span className="min-w-0 flex-1 truncate">{part.label}</span>
                            <span className="text-right tabular-nums">{signedRate(part.value)}</span>
                          </li>
                        ))}
                      </ul>
                      <p className="mt-3 text-xs text-faint">Stand {month(Date.parse(`${economy.prices.month}-01T00:00:00Z`))}.</p>
                    </>
                  ) : (
                    <p className="py-6 text-sm text-dim">Dazu liegen gerade keine Zahlen vor.</p>
                  )}
                </Block>
                <Block title="Wechselkurse" hint="für 1 Euro">
                  {economy.currencies ? (
                    <>
                      <ul className="-mt-2">
                        {economy.currencies.list.map((entry) => (
                          <li key={entry.code} className="flex min-h-11 items-center gap-4 border-b text-sm last:border-0">
                            <span className="min-w-0 flex-1 truncate">{entry.name}</span>
                            <span className="text-dim tabular-nums">
                              {entry.before === null ? '' : signedRate((entry.value / entry.before - 1) * 100)}
                            </span>
                            <span className="w-20 text-right tabular-nums">{exchange(entry.value)}</span>
                          </li>
                        ))}
                      </ul>
                      <p className="mt-3 text-xs text-faint">
                        Kurs vom {dateText(economy.currencies.day)}, die Prozente zeigen die Veränderung in etwa vier Wochen.
                      </p>
                    </>
                  ) : (
                    <p className="py-6 text-sm text-dim">Dazu liegen gerade keine Kurse vor.</p>
                  )}
                </Block>
              </div>
            </div>
          )
        }}
      </Gate>
      <Origin answer={answer} />
    </Page>
  )
}
