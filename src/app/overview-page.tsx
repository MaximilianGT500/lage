import { TriangleAlert } from 'lucide-react'
import { useState } from 'react'
import { namesOf, stateNames } from '../../shared/states.ts'
import type { Area, Incident, Status } from '../../shared/types.ts'
import { useData } from '../lib/data.ts'
import { count, fuelPrice, gigawatts, month, number, oneDecimal, percent, rate } from '../lib/format.ts'
import { useTitle } from '../lib/hooks.ts'
import { go, href } from '../lib/route.ts'
import { Block, Figure, Figures } from '../ui/chart.tsx'
import { Time } from '../ui/marks.tsx'
import { Page } from '../ui/shell.tsx'
import { Notice } from '../ui/state.tsx'
import { GermanyMap, strongestName } from './map.tsx'
import { SeverityIcon, StateIcon } from './marks.tsx'
import { Gate } from './parts.tsx'

const AreaRow = ({ area }: { area: Area }) => (
  <li className="border-b last:border-0">
    <a href={area.path} className="-mx-2 flex min-h-11 items-center gap-3 rounded-md px-2 py-2 text-sm hover:bg-hover">
      <StateIcon state={area.state} named />
      <span className="grid min-w-0 flex-1 gap-x-4 sm:grid-cols-[11rem_minmax(0,1fr)]">
        <span className="font-medium">{area.name}</span>
        <span className="text-pretty text-dim">{area.text}</span>
      </span>
    </a>
  </li>
)

const IncidentRow = ({ incident }: { incident: Incident }) => (
  <li className="border-b last:border-0">
    <a href={incident.path} className="-mx-2 flex min-h-11 items-center gap-3 rounded-md px-2 py-2 text-sm hover:bg-hover">
      <SeverityIcon severity={incident.severity} named />
      <span className="min-w-0 flex-1">
        <span className="block truncate">{incident.title}</span>
        <span className="block truncate text-xs text-faint">
          {[
            incident.text,
            incident.states.length > 3 ? count(incident.states.length, 'Bundesland', 'Bundesländer') : namesOf(incident.states).join(', '),
          ]
            .filter(Boolean)
            .join(', ')}
        </span>
      </span>
      {incident.startsAt !== null && <Time value={incident.startsAt} className="text-xs text-faint" />}
    </a>
  </li>
)

export function OverviewPage() {
  useTitle('Lage in Deutschland')
  const { data, error, reload } = useData<Status>('/data/status')
  const [state, setState] = useState<string | null>(null)
  return (
    <Page title="Lage in Deutschland" description={data?.summary ?? 'Energie, Warnungen, Ausfälle, Umwelt und Alltag auf einen Blick.'}>
      <Gate data={data} error={error} reload={reload}>
        {(status) => {
          const { load, e10, gas, beds, reachable, air, inflation } = status.figures
          const affected = Object.keys(status.states).length
          return (
            <div className="flex flex-col gap-10">
              <Figures>
                <Figure
                  label="Stromverbrauch"
                  value={load?.megawatts ?? null}
                  previous={null}
                  format={gigawatts}
                  note={load ? `${percent(load.utilization)} der Wochenspitze` : undefined}
                  empty="Die Bundesnetzagentur ist gerade nicht abrufbar"
                />
                <Figure
                  label="Super E10"
                  value={e10}
                  previous={null}
                  format={fuelPrice}
                  note={e10 === null ? undefined : 'Schnitt je Liter'}
                  empty="Spritpreise sind gerade nicht verfügbar"
                />
                <Figure
                  label="Gasspeicher"
                  value={gas?.percent ?? null}
                  previous={null}
                  format={rate}
                  note={gas ? `${oneDecimal(gas.terawattHours)} TWh gespeichert` : undefined}
                  empty="Der Lagebericht Gas ist gerade nicht abrufbar"
                />
                <Figure
                  label="Warnungen"
                  value={status.warnings}
                  previous={null}
                  format={number}
                  note={
                    status.warnings === null
                      ? undefined
                      : affected
                        ? `in ${affected === 1 ? 'einem Bundesland' : `${affected} Bundesländern`}`
                        : 'bundesweit'
                  }
                  empty="Die Warnungen des Bundes sind gerade nicht abrufbar"
                />
                <Figure
                  label="Dienste erreichbar"
                  value={reachable?.online ?? null}
                  previous={null}
                  format={(value) => `${value} von ${reachable!.total}`}
                  note={reachable ? 'von uns gemessen' : undefined}
                  empty="Unsere Messung läuft gerade nicht"
                />
                <Figure
                  label="Intensivbetten frei"
                  value={beds?.free ?? null}
                  previous={null}
                  format={number}
                  note={beds ? `${percent(beds.share)} aller Betten` : undefined}
                  empty="Das Intensivregister ist gerade nicht abrufbar"
                />
                <Figure
                  label="Gute Luft"
                  value={air?.good ?? null}
                  previous={null}
                  format={percent}
                  note={air ? `von ${number(air.stations)} Messstellen` : undefined}
                  empty="Das Umweltbundesamt ist gerade nicht abrufbar"
                />
                <Figure
                  label="Inflation"
                  value={inflation?.value ?? null}
                  previous={null}
                  format={rate}
                  note={inflation ? `im ${month(inflation.at)}` : undefined}
                  empty="Eurostat ist gerade nicht abrufbar"
                />
              </Figures>

              <div className="grid grid-cols-1 gap-10 lg:grid-cols-[minmax(0,1fr)_20rem]">
                <div className="flex min-w-0 flex-col gap-10">
                  <Block title="Kritische Infrastruktur">
                    <ul className="-mt-2">
                      {status.areas
                        .filter((area) => area.critical)
                        .map((area) => (
                          <AreaRow key={area.id} area={area} />
                        ))}
                    </ul>
                  </Block>
                  <Block
                    title="Was gerade auffällt"
                    hint={status.incidents.length ? number(status.incidents.length) : undefined}
                    action={
                      <a href="/warnungen" className="tap rounded text-sm text-dim hover:text-fg">
                        Alle Warnungen
                      </a>
                    }
                  >
                    {status.missing.length > 0 && (
                      <Notice tone="warning" icon={<TriangleAlert />} title="Dieses Bild ist unvollständig" className="mb-4">
                        Gerade fehlen Daten zu {status.missing.join(', ')}. Hier nichts zu sehen heißt nicht, dass nichts los ist.
                      </Notice>
                    )}
                    {status.incidents.length ? (
                      <ul className="-mt-2">
                        {status.incidents.slice(0, 8).map((incident) => (
                          <IncidentRow key={incident.id} incident={incident} />
                        ))}
                      </ul>
                    ) : (
                      !status.missing.length && (
                        <p className="py-6 text-sm text-dim">Nichts Auffälliges. Neue Meldungen erscheinen hier von selbst.</p>
                      )
                    )}
                  </Block>
                </div>
                <Block title="Warnungen nach Land" className="max-lg:order-first">
                  <GermanyMap
                    label={
                      affected
                        ? `Karte. Warnungen in: ${Object.entries(status.states)
                            .map(([code, level]) => `${stateNames[code]} ${strongestName(level)}`)
                            .join(', ')}.`
                        : status.warnings === null
                          ? 'Karte. Warnungen sind gerade nicht abrufbar.'
                          : 'Karte. Keine Warnungen.'
                    }
                    severity={status.states}
                    onState={setState}
                    onPick={(code) => go(href('/warnungen', { land: code }))}
                    className="mx-auto max-w-80"
                  />
                  <p className="mt-3 flex min-h-5 items-center justify-between gap-4 text-xs text-dim" role="status">
                    {state ? (
                      <>
                        <span className="text-fg">{stateNames[state]}</span>
                        <span>{strongestName(status.states[state] ?? 0)}</span>
                      </>
                    ) : (
                      <>
                        <span className="flex items-center gap-1.5">
                          <span className="size-2.5 rounded-[2px] bg-amber/50" /> Gering bis mittel
                        </span>
                        <span className="flex items-center gap-1.5">
                          <span className="size-2.5 rounded-[2px] bg-red/60" /> Schwer bis extrem
                        </span>
                      </>
                    )}
                  </p>
                </Block>
              </div>

              <Block title="Umwelt und Alltag">
                <ul className="-mt-2">
                  {status.areas
                    .filter((area) => !area.critical)
                    .map((area) => (
                      <AreaRow key={area.id} area={area} />
                    ))}
                </ul>
              </Block>
              <p className="border-t pt-4 text-xs text-pretty text-faint">
                Diese Seite ist kein amtlicher Warndienst und kann lückenhaft sein. Bei Gefahr gelten die Hinweise der Behörden, im Notfall
                hilft die 112.
              </p>
            </div>
          )
        }}
      </Gate>
    </Page>
  )
}
