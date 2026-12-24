import { useState } from 'react'
import { stateNames } from '../../shared/states.ts'
import type { Air, AirLevel, Pollen, PollenKind } from '../../shared/types.ts'
import { useData } from '../lib/data.ts'
import { cn } from '../lib/cn.ts'
import { count, dayText, number, percent } from '../lib/format.ts'
import { useTitle } from '../lib/hooks.ts'
import { persisted, useStore } from '../lib/store.ts'
import { Badge, type Tone } from '../ui/badge.tsx'
import { Button } from '../ui/button.tsx'
import { Block, Figure, Figures } from '../ui/chart.tsx'
import { Segmented } from '../ui/controls.tsx'
import { SearchInput } from '../ui/field.tsx'
import { LevelMark, Time } from '../ui/marks.tsx'
import { Select } from '../ui/select.tsx'
import { Page } from '../ui/shell.tsx'
import { Empty } from '../ui/state.tsx'
import { matches, PAGE, Rest, useSearch } from './list.tsx'
import { GaugeOutline } from './marks.tsx'
import { Gate, Origin, RowsLoading, Stale, Table } from './parts.tsx'

const grades: Record<AirLevel, { label: string; tone: Tone | null }> = {
  0: { label: 'Sehr gut', tone: null },
  1: { label: 'Gut', tone: null },
  2: { label: 'Mäßig', tone: 'amber' },
  3: { label: 'Schlecht', tone: 'red' },
  4: { label: 'Sehr schlecht', tone: 'red' },
}

const plants: Record<PollenKind, string> = {
  hazel: 'Hasel',
  alder: 'Erle',
  ash: 'Esche',
  birch: 'Birke',
  grasses: 'Gräser',
  rye: 'Roggen',
  mugwort: 'Beifuß',
  ambrosia: 'Ambrosia',
}
const strengths: Record<string, string> = {
  0: 'Keine',
  0.5: 'Kaum',
  1: 'Gering',
  1.5: 'Gering bis mittel',
  2: 'Mittel',
  2.5: 'Mittel bis stark',
  3: 'Stark',
}
const chosenRegion = persisted('pollen-region', 'all')

function Strength({ value }: { value: number | null }) {
  if (value === null) return <span className="text-faint">Ohne Angabe</span>
  if (value === 0) return <span className="text-faint">Keine</span>
  return (
    <span className="flex min-w-0 items-center gap-2">
      <LevelMark level={value >= 2.5 ? 3 : value >= 1.5 ? 2 : 1} />
      <span className={cn('truncate', value < 1 && 'text-dim')}>{strengths[value] ?? 'Mittel'}</span>
    </span>
  )
}

function PollenBlock() {
  const { data, answer, error, reload } = useData<Pollen>('/data/pollen')
  const picked = useStore(chosenRegion)
  const region = data?.regions.find((entry) => entry.id === picked)
  const most = (kind: PollenKind, day: number) => {
    const values = data?.regions.flatMap((entry) => entry.values[kind][day] ?? []) ?? []
    return values.length ? Math.max(...values) : null
  }
  const days = data
    ? [0, 1, 2].map((ahead) => dayText(new Date(Date.parse(`${data.day}T12:00:00Z`) + ahead * 86_400_000).toISOString().slice(0, 10)))
    : []
  return (
    <Block
      title="Pollenflug"
      action={
        data && (
          <Select
            size="sm"
            label="Gebiet"
            className="w-60 max-sm:w-44"
            value={region ? picked : 'all'}
            onChange={(next) => chosenRegion.set(next)}
            options={[
              { value: 'all', label: 'Ganz Deutschland, höchster Wert' },
              ...data.regions.map((entry) => ({ value: entry.id, label: entry.name })),
            ]}
          />
        )
      }
    >
      <Stale answer={answer} />
      <Gate data={data} error={error} reload={reload} loading={<RowsLoading rows={8} />}>
        {() => (
          <>
            <div className="flex h-9 items-center gap-4 border-b text-xs text-faint">
              <span className="w-24 shrink-0 md:w-48">Pflanze</span>
              {days.map((day, index) => (
                <span key={day} className={cn('min-w-0 flex-1 truncate', index === 2 && 'max-md:hidden')}>
                  {day}
                </span>
              ))}
            </div>
            <ul>
              {(Object.keys(plants) as PollenKind[]).map((kind) => (
                <li key={kind} className="flex min-h-11 items-center gap-4 border-b text-sm">
                  <span className="w-24 shrink-0 font-medium md:w-48">{plants[kind]}</span>
                  {[0, 1, 2].map((day) => (
                    <span key={day} className={cn('min-w-0 flex-1', day === 2 && 'max-md:hidden')}>
                      <Strength value={region ? region.values[kind][day as 0 | 1 | 2] : most(kind, day)} />
                    </span>
                  ))}
                </li>
              ))}
            </ul>
            <p className="mt-3 text-xs text-pretty text-faint">Vorhersage des Deutschen Wetterdienstes, jeden Tag gegen 11 Uhr neu.</p>
          </>
        )}
      </Gate>
    </Block>
  )
}

const micrograms = (value: number) => `${number(value)} µg/m³`

export function AirPage() {
  useTitle('Luft und Pollen')
  const { params, text, search, set, reset } = useSearch('/luft')
  const { data, answer, error, reload } = useData<Air>('/data/air')
  const [limit, setLimit] = useState(20)
  const view = params.ansicht === 'schlecht' ? 'bad' : params.ansicht === 'maessig' ? 'fair' : 'all'
  const least = { all: 0, fair: 2, bad: 3 }[view]
  return (
    <Page title="Luft und Pollen" description="Luftqualität an den Messstellen von Bund und Ländern und der Pollenflug der nächsten Tage.">
      <Stale answer={answer} />
      <div className="flex flex-col gap-10">
        <Gate data={data} error={error} reload={reload}>
          {(air) => {
            const total = air.stations.length
            const rows = air.stations.filter(
              (station) => station.level >= least && matches(text, station.name, station.city, station.state && stateNames[station.state]!),
            )
            return (
              <>
                <Figures>
                  <Figure
                    label="Gut oder sehr gut"
                    value={(air.levels[0] + air.levels[1]) / total}
                    previous={null}
                    format={percent}
                    note={`der ${number(total)} Messstellen`}
                    empty=""
                  />
                  <Figure
                    label="Schlecht"
                    value={air.levels[3] + air.levels[4]}
                    previous={null}
                    format={number}
                    note={`${count(air.levels[2], 'Stelle', 'Stellen')} mäßig`}
                    empty=""
                  />
                  <Figure
                    label="Feinstaub PM2,5"
                    value={air.medians.pm25}
                    previous={null}
                    format={micrograms}
                    note="typischer Wert"
                    empty="Dafür liegen gerade keine Werte vor"
                  />
                  <Figure
                    label="Stickstoffdioxid"
                    value={air.medians.no2}
                    previous={null}
                    format={micrograms}
                    note="typischer Wert"
                    empty="Dafür liegen gerade keine Werte vor"
                  />
                </Figures>
                <PollenBlock />
                <Block title="Messstellen" hint="in µg/m³">
                  <div className="mb-3 flex flex-wrap items-center gap-2">
                    <SearchInput
                      value={text}
                      onChange={search}
                      placeholder="Stadt oder Bundesland"
                      aria-label="Messstellen durchsuchen"
                      className="w-full sm:w-72"
                    />
                    <Segmented
                      label="Ansicht"
                      className="sm:ml-auto"
                      value={view}
                      onChange={(next) => set({ ansicht: next === 'bad' ? 'schlecht' : next === 'fair' ? 'maessig' : undefined })}
                      options={[
                        { value: 'all', label: 'Alle' },
                        { value: 'fair', label: 'Ab mäßig' },
                        { value: 'bad', label: 'Schlecht' },
                      ]}
                    />
                  </div>
                  {rows.length ? (
                    <>
                      <Table
                        head={
                          <>
                            <span className="flex-1">{count(rows.length, 'Messstelle', 'Messstellen')}</span>
                            <span className="w-32">Luftqualität</span>
                            <span className="w-16 text-right">PM2,5</span>
                            <span className="w-16 text-right">PM10</span>
                            <span className="w-16 text-right">NO₂</span>
                            <span className="w-16 text-right">Ozon</span>
                          </>
                        }
                      >
                        {rows.slice(0, limit).map((station) => {
                          const grade = grades[station.level]
                          return (
                            <li key={station.id} className="flex min-h-15 items-center gap-4 border-b py-2">
                              <span className="min-w-0 flex-1">
                                <span className="block truncate text-sm font-medium">{station.name}</span>
                                <span className="block truncate text-xs text-dim">
                                  {[station.kind, station.state && stateNames[station.state]].filter(Boolean).join(', ')}
                                </span>
                              </span>
                              <span className="flex shrink-0 md:w-32">
                                {grade.tone ? (
                                  <Badge tone={grade.tone}>{grade.label}</Badge>
                                ) : (
                                  <span className="text-sm text-dim">{grade.label}</span>
                                )}
                              </span>
                              {(['pm25', 'pm10', 'no2', 'o3'] as const).map((key) => (
                                <span key={key} className="hidden w-16 text-right text-sm text-dim tabular-nums md:block">
                                  {station.values[key] ?? '–'}
                                </span>
                              ))}
                            </li>
                          )
                        })}
                      </Table>
                      <Rest total={rows.length} limit={limit} onMore={() => setLimit(limit + PAGE)} />
                    </>
                  ) : (
                    <Empty
                      className="border-t"
                      icon={<GaugeOutline />}
                      title={text ? 'Keine Treffer' : 'Nirgends schlechte Luft'}
                      body={
                        text ? `Zu „${text}“ gibt es in dieser Ansicht keine Messstelle.` : 'Alle Messstellen liegen unter dieser Stufe.'
                      }
                      action={<Button onClick={reset}>Alle Messstellen zeigen</Button>}
                    />
                  )}
                  <p className="mt-3 max-w-[75ch] text-xs text-pretty text-faint">
                    Bewertet wird immer der schlechteste Schadstoff. Stunde bis <Time value={air.measuredAt} />, die Werte sind vorläufig.
                  </p>
                </Block>
              </>
            )
          }}
        </Gate>
      </div>
      <Origin answer={answer} />
    </Page>
  )
}
