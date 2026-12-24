import { CalendarCheck } from 'lucide-react'
import { useState } from 'react'
import { namesOf, stateNames } from '../../shared/states.ts'
import type { Holidays, Recall } from '../../shared/types.ts'
import { useData } from '../lib/data.ts'
import { cn } from '../lib/cn.ts'
import { count, daysUntil, dayText, number, shortDay } from '../lib/format.ts'
import { useNow, useTitle } from '../lib/hooks.ts'
import { Badge } from '../ui/badge.tsx'
import { Button } from '../ui/button.tsx'
import { Block, Figure, Figures } from '../ui/chart.tsx'
import { SearchInput } from '../ui/field.tsx'
import { Time } from '../ui/marks.tsx'
import { Select } from '../ui/select.tsx'
import { Page } from '../ui/shell.tsx'
import { Empty } from '../ui/state.tsx'
import { matches, PAGE, Rest, useSearch } from './list.tsx'
import { GermanyMap } from './map.tsx'
import { GaugeOutline } from './marks.tsx'
import { Gate, Origin, RowsLoading, Stale, Table } from './parts.tsx'

const everywhere = Object.keys(stateNames).length
const where = (states: string[]) =>
  states.length === everywhere ? 'Bundesweit' : states.length > 4 ? `${states.length} Länder` : namesOf(states).join(', ')
const names = (states: string[]) => namesOf(states).join(', ')

export function HolidaysPage() {
  useTitle('Ferien und Feiertage')
  const now = useNow()
  const { data, answer, error, reload } = useData<Holidays>('/data/holidays')
  const [active, setActive] = useState<string | null>(null)
  return (
    <Page title="Ferien und Feiertage" description="Wer gerade Ferien hat und wann der nächste freie Tag kommt.">
      <Stale answer={answer} />
      <Gate data={data} error={error} reload={reload}>
        {({ days, breaks }) => {
          const ahead = days.filter((day) => daysUntil(day.day, now) >= 0)
          const next = ahead[0]
          const shared = ahead.find((day) => day.nationwide)
          const rows = Object.entries(stateNames).map(([code, name]) => {
            const rest = breaks.find((entry) => entry.state === code && daysUntil(entry.to, now) >= 0)
            return { code, name, rest, running: rest ? daysUntil(rest.from, now) <= 0 : false }
          })
          const resting = rows.filter((row) => row.running)
          const soon = rows
            .filter((row) => row.rest && !row.running)
            .sort((left, right) => left.rest!.from.localeCompare(right.rest!.from))[0]
          const picked = rows.find((row) => row.code === active)
          return (
            <div className="flex flex-col gap-10">
              <Figures>
                <Figure
                  label="Heute Schulferien"
                  value={resting.length}
                  previous={null}
                  format={(value) => (value === everywhere ? 'Überall' : value ? count(value, 'Land', 'Länder') : 'Nirgends')}
                  note={resting.length ? undefined : soon && `ab ${shortDay(soon.rest!.from)} in ${soon.name}`}
                  empty=""
                />
                <Figure
                  label="Nächster Feiertag"
                  value={next ? daysUntil(next.day, now) : null}
                  previous={null}
                  format={() => dayText(next!.day, now)}
                  note={next?.name}
                  empty="Dazu liegen gerade keine Daten vor"
                />
                <Figure
                  label="Wieder bundesweit frei"
                  value={shared ? daysUntil(shared.day, now) : null}
                  previous={null}
                  format={() => dayText(shared!.day, now)}
                  note={shared?.name}
                  empty="Dazu liegen gerade keine Daten vor"
                />
                <Figure
                  label="Feiertage bundesweit"
                  value={days.filter((day) => day.nationwide).length}
                  previous={null}
                  format={number}
                  note="in 12 Monaten"
                  empty=""
                />
              </Figures>
              <div className="grid grid-cols-1 gap-10 lg:grid-cols-[minmax(0,1fr)_18rem]">
                <Block title="Schulferien nach Land">
                  <Table
                    head={
                      <>
                        <span className="flex-1">Land</span>
                        <span className="w-40">Ferien</span>
                        <span className="w-56">Zeitraum</span>
                        <span className="w-24 text-right">Noch</span>
                      </>
                    }
                  >
                    {rows.map(({ code, name, rest, running }) => (
                      <li key={code} className="flex min-h-15 items-center gap-4 border-b py-2 text-sm md:min-h-11 md:py-0">
                        <span className="min-w-0 flex-1">
                          <span className="block truncate font-medium">{name}</span>
                          {rest && (
                            <span className="block truncate text-xs text-dim md:hidden">
                              {rest.name} {running ? 'bis' : 'ab'} {shortDay(running ? rest.to : rest.from)}
                            </span>
                          )}
                        </span>
                        <span className="hidden w-40 truncate text-dim md:block">{rest?.name ?? 'Ohne Angabe'}</span>
                        <span className="hidden w-56 truncate text-dim tabular-nums md:block">
                          {rest && (rest.from === rest.to ? shortDay(rest.from) : `${shortDay(rest.from)} bis ${shortDay(rest.to)}`)}
                        </span>
                        <span className="w-24 shrink-0 text-right">
                          {rest &&
                            (running ? (
                              <Badge tone="green" icon={<CalendarCheck />}>
                                {count(daysUntil(rest.to, now) + 1, 'Tag', 'Tage')}
                              </Badge>
                            ) : (
                              <span className="text-faint tabular-nums">in {count(daysUntil(rest.from, now), 'Tag', 'Tagen')}</span>
                            ))}
                        </span>
                      </li>
                    ))}
                  </Table>
                </Block>
                <Block title="Wer heute frei hat" className="max-lg:order-first">
                  <GermanyMap
                    label={
                      resting.length
                        ? `Karte. Schulferien in: ${resting.map((row) => row.name).join(', ')}.`
                        : 'Karte. Heute sind nirgends Schulferien.'
                    }
                    shades={Object.fromEntries(resting.map((row) => [row.code, 4]))}
                    onState={setActive}
                    className="mx-auto max-w-72"
                  />
                  <p className="mt-3 flex min-h-5 items-center justify-between gap-4 text-xs text-dim" role="status">
                    {picked ? (
                      <>
                        <span className="text-fg">{picked.name}</span>
                        <span className="truncate">{picked.running ? picked.rest!.name : 'Schule'}</span>
                      </>
                    ) : (
                      <span className="flex items-center gap-1.5">
                        <span className="size-2.5 rounded-[2px]" style={{ background: 'var(--color-heat-4)' }} /> Schulferien
                      </span>
                    )}
                  </p>
                </Block>
              </div>
              <Block title="Feiertage" hint="nächste 12 Monate">
                <Table
                  head={
                    <>
                      <span className="w-56">Datum</span>
                      <span className="flex-1">Feiertag</span>
                      <span className="w-80">Wo</span>
                    </>
                  }
                >
                  {ahead.map((day) => (
                    <li
                      key={`${day.day}-${day.name}`}
                      className="flex min-h-15 items-center gap-4 border-b py-2 text-sm md:min-h-11 md:py-0"
                    >
                      <span className={cn('w-28 shrink-0 tabular-nums md:w-56', daysUntil(day.day, now) < 2 ? 'font-medium' : 'text-dim')}>
                        {daysUntil(day.day, now) < 2 ? dayText(day.day, now) : shortDay(day.day)}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate">{day.name}</span>
                        <span className="block truncate text-xs text-faint md:hidden">{where(day.states)}</span>
                      </span>
                      <span className="hidden w-80 truncate text-dim md:block" title={names(day.states)}>
                        {where(day.states)}
                      </span>
                    </li>
                  ))}
                </Table>
              </Block>
            </div>
          )
        }}
      </Gate>
      <Origin answer={answer}>Bewegliche Ferientage einzelner Schulen und Feiertage einzelner Orte fehlen hier.</Origin>
    </Page>
  )
}

export function RecallsPage() {
  useTitle('Rückrufe')
  const { params, text, search, set, reset } = useSearch('/rueckrufe')
  const { data, answer, error, reload } = useData<Recall[]>('/data/recalls')
  const [limit, setLimit] = useState(PAGE)
  const state = params.land && stateNames[params.land] ? params.land : 'all'
  return (
    <Page title="Rückrufe" description="Lebensmittel, Kosmetik und Alltagsprodukte, vor denen Bund und Länder warnen.">
      <Stale answer={answer} />
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <SearchInput
          value={text}
          onChange={search}
          placeholder="Produkt, Hersteller oder Grund"
          aria-label="Rückrufe durchsuchen"
          className="w-full sm:w-72"
        />
        <Select
          size="sm"
          label="Bundesland"
          className="w-56 max-sm:w-full sm:ml-auto"
          value={state}
          onChange={(land) => set({ land: land === 'all' ? undefined : land })}
          options={[
            { value: 'all', label: 'Alle Bundesländer' },
            ...Object.entries(stateNames).map(([value, label]) => ({ value, label })),
          ]}
        />
      </div>
      <Gate data={data} error={error} reload={reload} loading={<RowsLoading rows={10} />}>
        {(recalls) => {
          const rows = recalls.filter(
            (recall) =>
              (state === 'all' || recall.states.includes(state)) &&
              matches(text, recall.title, recall.maker, recall.reasons.join(' '), recall.batch),
          )
          return rows.length ? (
            <>
              <Table
                head={
                  <>
                    <span className="flex-1">{count(rows.length, 'Rückruf', 'Rückrufe')}</span>
                    <span className="w-56">Grund</span>
                    <span className="w-52">Verkauft in</span>
                    <span className="w-16 text-right">Datum</span>
                  </>
                }
              >
                {rows.slice(0, limit).map((recall) => (
                  <li key={recall.id} className="border-b">
                    <a
                      href={recall.url}
                      target="_blank"
                      rel="noreferrer"
                      className="-mx-2 flex min-h-15 items-center gap-4 rounded-md px-2 py-2 hover:bg-hover"
                    >
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-medium">{recall.title}</span>
                        <span className="block truncate text-xs text-dim">{recall.maker}</span>
                        <span className="block truncate text-xs text-faint md:hidden">
                          {[recall.reasons.join(', '), where(recall.states)].filter(Boolean).join(', ')}
                        </span>
                      </span>
                      <span className="hidden w-56 md:flex">{recall.reasons.length > 0 && <Badge>{recall.reasons.join(', ')}</Badge>}</span>
                      <span className="hidden w-52 truncate text-sm text-dim md:block" title={names(recall.states)}>
                        {where(recall.states) || 'Ohne Angabe'}
                      </span>
                      <Time value={recall.publishedAt} className="shrink-0 text-right text-xs text-faint md:w-16" />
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
              title="Kein Rückruf"
              body={text ? `Zu „${text}“ gibt es in dieser Ansicht nichts.` : 'Für dieses Land liegt zuletzt nichts vor.'}
              action={<Button onClick={reset}>Alle Rückrufe zeigen</Button>}
            />
          )
        }}
      </Gate>
      <Origin answer={answer}>Ein Klick öffnet die amtliche Meldung mit Bild, Haltbarkeit und Kontakt.</Origin>
    </Page>
  )
}
