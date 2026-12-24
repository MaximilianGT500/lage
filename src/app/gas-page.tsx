import { CircleCheck } from 'lucide-react'
import type { Gas, Warning } from '../../shared/types.ts'
import { useData } from '../lib/data.ts'
import { date, number, oneDecimal, rate, signed } from '../lib/format.ts'
import { useTitle } from '../lib/hooks.ts'
import { href } from '../lib/route.ts'
import { Block, Figure, Figures, Trend } from '../ui/chart.tsx'
import { Page } from '../ui/shell.tsx'
import { SeverityIcon, StateIcon } from './marks.tsx'
import { External, Gate, Origin, Stale } from './parts.tsx'
import { regionOf } from './warnings-page.tsx'

const stages = [
  { key: 'early', name: 'Frühwarnstufe', text: 'Der Markt versorgt sich selbst, die Behörden beobachten genauer.' },
  { key: 'alarm', name: 'Alarmstufe', text: 'Die Versorgung ist gestört, der Markt kommt noch allein zurecht.' },
  { key: 'emergency', name: 'Notfallstufe', text: 'Der Staat verteilt das Gas. Haushalte und Kliniken sind geschützt.' },
] as const

const short = new Intl.DateTimeFormat('de-DE', { day: 'numeric', month: 'short' })
const energy = (value: number) => `${oneDecimal(value)} TWh`

export function GasPage() {
  useTitle('Gas')
  const { data, answer, error, reload } = useData<Gas>('/data/gas')
  const warnings = useData<Warning[]>('/data/warnings')
  const reports = (warnings.data ?? []).filter((warning) => warning.sector === 'heat' && !warning.allClear)
  return (
    <Page
      title="Gas"
      description={
        data
          ? `Lagebericht der Bundesnetzagentur vom ${date(data.assessedAt)}.`
          : 'Wie voll die Speicher sind und wie viel Gas ins Land kommt.'
      }
    >
      <Stale answer={answer} />
      <Gate data={data} error={error} reload={reload}>
        {(gas) => {
          const week = gas.imports ? `${gas.imports.from.slice(0, 6)} bis ${gas.imports.to.slice(0, 6)}` : undefined
          const before = gas.history.findLast((point) => point.at <= gas.assessedAt - 6.5 * 86_400_000)
          const change = before ? gas.percent - before.percent : null
          return (
            <div className="flex flex-col gap-10">
              <Figures>
                <Figure
                  label="Speicherstand"
                  value={gas.percent}
                  previous={null}
                  format={rate}
                  note={change === null ? 'aller deutschen Speicher' : `${signed(change)} Punkte in 7 Tagen`}
                  empty=""
                />
                <Figure label="Gespeichert" value={gas.terawattHours} previous={null} format={energy} note="Gas in Speichern" empty="" />
                <Figure
                  label="Über Pipelines"
                  value={gas.imports?.pipeline ?? null}
                  previous={null}
                  format={energy}
                  note={week}
                  empty="Im Bericht steht dazu gerade nichts"
                />
                <Figure
                  label="Über LNG-Terminals"
                  value={gas.imports?.lng ?? null}
                  previous={null}
                  format={energy}
                  note={gas.imports?.utilization == null ? week : `zu ${number(Math.round(gas.imports.utilization))} % ausgelastet`}
                  empty="Im Bericht steht dazu gerade nichts"
                />
              </Figures>
              <Block title="Verlauf des Speicherstands" hint="in Prozent">
                <div className="min-h-60">
                  {gas.history.length > 2 ? (
                    <Trend
                      filled
                      points={gas.history.map((point) => ({
                        label: date(point.at),
                        tick: short.format(point.at),
                        values: { level: point.percent },
                      }))}
                      lines={[{ key: 'level', label: 'Speicherstand', ink: 1 }]}
                      format={rate}
                      summary={`Speicherstand zuletzt ${rate(gas.percent)}`}
                    />
                  ) : (
                    <p className="py-6 text-sm text-pretty text-dim">
                      Der Verlauf wächst mit der Zeit. Mit jedem neuen Lagebericht kommt ein Wert dazu.
                    </p>
                  )}
                </div>
              </Block>
              <div className="grid grid-cols-1 gap-10 lg:grid-cols-2">
                <Block title="Notfallplan Gas">
                  <p className="mb-3 text-sm text-pretty text-dim">
                    {gas.stage
                      ? `Es gilt die ${stages.find((stage) => stage.key === gas.stage)!.name}. `
                      : 'Welche Stufe gilt, steht gerade nicht im Bericht. '}
                    {gas.stable && 'Die Bundesnetzagentur nennt die Versorgung stabil.'}
                  </p>
                  <ul>
                    {stages.map((stage) => (
                      <li key={stage.key} className="flex min-h-15 items-center gap-3 border-t py-2 text-sm">
                        <StateIcon
                          state={
                            gas.stage === stage.key
                              ? stage.key === 'early'
                                ? 'ok'
                                : stage.key === 'alarm'
                                  ? 'notice'
                                  : 'problem'
                              : 'unknown'
                          }
                        />
                        <span className="min-w-0 flex-1">
                          <span className={gas.stage === stage.key ? 'font-medium' : 'text-dim'}>{stage.name}</span>
                          <span className="block text-xs text-pretty text-faint">{stage.text}</span>
                        </span>
                        {gas.stage === stage.key && <span className="text-xs text-dim">gilt gerade</span>}
                      </li>
                    ))}
                  </ul>
                </Block>
                <Block title="Ausfälle bei Gas und Wärme">
                  {reports.length ? (
                    <ul className="-mt-2">
                      {reports.map((warning) => (
                        <li key={warning.id} className="border-b last:border-0">
                          <a
                            href={href(`/warnungen/${encodeURIComponent(warning.id)}`)}
                            className="-mx-2 flex min-h-11 items-center gap-3 rounded-md px-2 py-2 text-sm hover:bg-hover"
                          >
                            <SeverityIcon severity={warning.severity} named />
                            <span className="min-w-0 flex-1">
                              <span className="block truncate">{warning.title}</span>
                              <span className="block truncate text-xs text-faint">
                                {[warning.area, regionOf(warning)].filter(Boolean).join(', ')}
                              </span>
                            </span>
                          </a>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="flex items-center gap-2 text-sm text-dim">
                      {warnings.data ? (
                        <>
                          <CircleCheck className="size-4 shrink-0 text-green" /> Keine amtliche Meldung.
                        </>
                      ) : (
                        'Die Warnungen des Bundes sind gerade nicht abrufbar.'
                      )}
                    </p>
                  )}
                  <p className="mt-4 text-sm text-pretty text-dim">
                    Riecht es nach Gas, mach die Fenster auf, lass Licht und Schalter in Ruhe, geh raus und ruf erst draußen den
                    Netzbetreiber oder die 112 an.
                  </p>
                  <p className="mt-3 text-xs text-pretty text-faint">
                    Verbrauch und Preise zeigt die{' '}
                    <External href="https://www.bundesnetzagentur.de/DE/Gasversorgung/aktuelle_gasversorgung/start.html">
                      Bundesnetzagentur
                    </External>{' '}
                    in eigenen Grafiken.
                  </p>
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
