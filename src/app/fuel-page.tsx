import { Hourglass } from 'lucide-react'
import { useEffect, useState } from 'react'
import type { Fuel, FuelPoint, FuelType, Station, StationSearch } from '../../shared/types.ts'
import { useData } from '../lib/data.ts'
import { cn } from '../lib/cn.ts'
import { count, hourLabel, hourOf, number, oneDecimal } from '../lib/format.ts'
import { useTitle } from '../lib/hooks.ts'
import { Badge } from '../ui/badge.tsx'
import { Button } from '../ui/button.tsx'
import { Block, Figure, Figures, Trend } from '../ui/chart.tsx'
import { Segmented } from '../ui/controls.tsx'
import { Select } from '../ui/select.tsx'
import { Page } from '../ui/shell.tsx'
import { Empty, LoadError, Notice } from '../ui/state.tsx'
import { GaugeOutline } from './marks.tsx'
import { Fetched, Origin, RowsLoading, Stale, Table } from './parts.tsx'
import { PlaceField, usePlace } from './place.tsx'

const fuels: { value: FuelType; label: string }[] = [
  { value: 'e10', label: 'E10' },
  { value: 'e5', label: 'E5' },
  { value: 'diesel', label: 'Diesel' },
]
const names: Record<FuelType, string> = { e5: 'Super E5', e10: 'Super E10', diesel: 'Diesel' }

export function Price({ value, className }: { value: number | null; className?: string }) {
  if (value === null) return <span className={cn('text-faint', className)}>–</span>
  const [whole = '', digits = ''] = value.toFixed(3).split('.')
  return (
    <span className={cn('whitespace-nowrap tabular-nums', className)} aria-label={`${whole},${digits} Euro`}>
      <span aria-hidden="true">
        {whole},{digits.slice(0, 2)}
        <sup className="top-[-0.45em] text-2xs">{digits[2]}</sup> €
      </span>
    </span>
  )
}

function StationRow({ station, fuel, best }: { station: Station; fuel: FuelType; best: boolean }) {
  return (
    <li className="border-b">
      <a
        href={`https://www.openstreetmap.org/?mlat=${station.lat.toFixed(5)}&mlon=${station.lng.toFixed(5)}#map=17/${station.lat.toFixed(5)}/${station.lng.toFixed(5)}`}
        target="_blank"
        rel="noreferrer"
        className="-mx-2 flex min-h-15 items-center gap-4 rounded-md px-2 py-2 hover:bg-hover"
      >
        <span className="min-w-0 flex-1">
          <span className="flex items-center gap-2 text-sm font-medium">
            <span className={cn('truncate', !station.open && 'text-dim')}>{station.brand}</span>
            {best && <Badge tone="green">Am günstigsten</Badge>}
            {!station.open && <Badge>Geschlossen</Badge>}
          </span>
          <span className="block truncate text-xs text-dim">
            {station.street}, {station.place}
          </span>
        </span>
        {fuels
          .filter((entry) => entry.value !== fuel)
          .map((entry) => (
            <Price key={entry.value} value={station.prices[entry.value]} className="hidden w-20 text-right text-sm text-dim md:block" />
          ))}
        <span className="w-16 shrink-0 text-right text-xs text-faint tabular-nums">{oneDecimal(station.distance)} km</span>
        <Price value={station.prices[fuel]} className={cn('w-20 shrink-0 text-right text-lg font-semibold', !station.open && 'text-dim')} />
      </a>
    </li>
  )
}

function Waiting({ seconds, message, retry }: { seconds: number; message: string; retry: () => void }) {
  const [left, setLeft] = useState(seconds)
  useEffect(() => {
    setLeft(seconds)
    const end = Date.now() + seconds * 1000
    const timer = setInterval(() => {
      const rest = Math.ceil((end - Date.now()) / 1000)
      setLeft(Math.max(0, rest))
      if (rest > 0) return
      clearInterval(timer)
      retry()
    }, 500)
    return () => clearInterval(timer)
  }, [seconds, message, retry])
  return (
    <Empty
      className="border-t"
      icon={<Hourglass />}
      title={left ? `Weiter in ${left} Sekunden` : 'Wird abgefragt'}
      body="Tankerkönig erlaubt nur eine Abfrage pro Minute, und gerade hat jemand anderes gesucht. Die Preise erscheinen dann von selbst."
    />
  )
}

function Results({
  code,
  radius,
  fuel,
  sort,
  onWiden,
}: {
  code: string
  radius: string
  fuel: FuelType
  sort: 'price' | 'distance'
  onWiden: () => void
}) {
  const { data, answer, error, loading, reload } = useData<StationSearch>(`/data/stations?code=${code}&radius=${radius}`)
  if (!data) {
    if (error?.code === 'busy') return <Waiting seconds={error.retryAfter} message={error.message} retry={reload} />
    if (error) return <LoadError className="border-t" body={error.message} retry={reload} />
    return <RowsLoading rows={6} />
  }
  const value = (station: Station) => station.prices[fuel] ?? Number.POSITIVE_INFINITY
  const rows = data.stations.toSorted(
    (left, right) =>
      Number(right.open) - Number(left.open) || (sort === 'price' ? value(left) - value(right) : 0) || left.distance - right.distance,
  )
  const open = rows.filter((station) => station.open && station.prices[fuel] !== null)
  const cheapest = open.length ? Math.min(...open.map(value)) : null
  const dearest = open.length ? Math.max(...open.map(value)) : null
  const saving = cheapest !== null && dearest !== null ? (dearest - cheapest) * 50 : 0
  if (!rows.length)
    return (
      <Empty
        className="border-t"
        icon={<GaugeOutline />}
        title="Keine Tankstelle im Umkreis"
        body={`Rund um ${data.place.name} gibt es im Umkreis von ${data.radius} km keine Tankstelle.`}
        action={Number(radius) < 15 ? <Button onClick={onWiden}>Umkreis auf 15 km vergrößern</Button> : undefined}
      />
    )
  return (
    <div className={cn(loading && 'opacity-60')}>
      <p className="mb-3 text-sm text-pretty text-dim">
        {open.length > 1 && saving >= 0.5 ? (
          <>
            Zwischen günstigster und teuerster offener Tankstelle liegen {number(Math.round((dearest! - cheapest!) * 100))} Cent, bei 50
            Litern sind das <span className="text-fg">{oneDecimal(saving)}0 €</span>.
          </>
        ) : (
          `${count(open.length, 'Tankstelle hat', 'Tankstellen haben')} gerade offen.`
        )}{' '}
        <Fetched what="Preise abgerufen" value={data.fetchedAt} />
      </p>
      <Table
        head={
          <>
            <span className="flex-1">{count(rows.length, 'Tankstelle', 'Tankstellen')}</span>
            {fuels
              .filter((entry) => entry.value !== fuel)
              .map((entry) => (
                <span key={entry.value} className="w-20 text-right">
                  {entry.label}
                </span>
              ))}
            <span className="w-16 text-right">Entfernung</span>
            <span className="w-20 text-right">{fuels.find((entry) => entry.value === fuel)?.label}</span>
          </>
        }
      >
        {rows.map((station) => (
          <StationRow
            key={station.id}
            station={station}
            fuel={fuel}
            best={station.open && value(station) === cheapest && open.length > 1 && cheapest !== dearest}
          />
        ))}
      </Table>
      {answer?.stale && <p className="mt-3 text-xs text-faint">Die Preise können veraltet sein.</p>}
    </div>
  )
}

export function FuelPage() {
  useTitle('Tanken')
  const { params, code, name, remembered, set, pick } = usePlace('/tanken')
  const average = useData<Fuel>('/data/fuel')
  const [days, setDays] = useState<'2' | '7' | '30'>('7')
  const history = useData<FuelPoint[]>(`/data/fuel/history?days=${days}`)

  const fuel = fuels.find((entry) => entry.value === params.sorte)?.value ?? 'e10'
  const sort = params.sortierung === 'entfernung' ? 'distance' : 'price'
  const radius = ['2', '5', '10', '15'].includes(params.umkreis ?? '') ? params.umkreis! : '5'

  const spread = days === '2' ? 3_600_000 : 0
  const points = (history.data ?? []).map((point) => ({
    label: days === '30' ? new Date(point.at).toLocaleDateString('de-DE', { day: 'numeric', month: 'long' }) : hourLabel(point.at),
    tick: spread
      ? hourOf(point.at)
      : new Date(point.at).toLocaleDateString('de-DE', days === '7' ? { weekday: 'short' } : { day: 'numeric', month: 'short' }),
    values: { price: point[fuel] === null ? null : point[fuel]! * 100 },
  }))

  return (
    <Page title="Tanken" description="Preise von über 14.000 Tankstellen, gemeldet an die Markttransparenzstelle für Kraftstoffe.">
      <Stale answer={average.answer} />
      {average.error && !average.data && (
        <Notice tone="warning" title="Spritpreise sind gerade nicht verfügbar" className="mb-6">
          {average.error.message}
        </Notice>
      )}
      <div className="flex flex-col gap-10">
        <section aria-label="Tankstellen suchen">
          <div className="mb-5 flex flex-wrap items-center gap-2">
            <PlaceField code={code} name={name} onPick={pick} />
            <Select
              size="sm"
              label="Umkreis"
              className="w-24"
              value={radius}
              onChange={(umkreis) => set({ umkreis })}
              options={['2', '5', '10', '15'].map((value) => ({ value, label: `${value} km` }))}
            />
            <Segmented label="Sorte" value={fuel} onChange={(sorte) => set({ sorte })} options={fuels} />
            <Segmented
              label="Sortierung"
              className="sm:ml-auto"
              value={sort}
              onChange={(next) => set({ sortierung: next === 'distance' ? 'entfernung' : undefined })}
              options={[
                { value: 'price', label: 'Preis' },
                { value: 'distance', label: 'Entfernung' },
              ]}
            />
          </div>
          {code ? (
            <Results key={`${code}-${radius}`} code={code} radius={radius} fuel={fuel} sort={sort} onWiden={() => set({ umkreis: '15' })} />
          ) : (
            <Empty
              className="border-y py-10"
              icon={<GaugeOutline />}
              title="Wo möchtest du tanken?"
              body="Gib einen Ort ein oder nutz deinen Standort. Er wird auf etwa einen Kilometer gerundet."
              action={
                remembered && (
                  <Button onClick={() => pick(remembered)}>
                    Zuletzt: {remembered.code} {remembered.name}
                  </Button>
                )
              }
            />
          )}
        </section>

        {average.data && (
          <>
            <Block title="Durchschnitt in Deutschland" className="border-t-0 pt-0">
              <Figures>
                {average.data.averages.map((entry) => (
                  <Figure
                    key={entry.type}
                    label={names[entry.type]}
                    value={entry.mean}
                    previous={null}
                    format={(value) => <Price value={value} />}
                    note={entry.dayAgo === null ? 'je Liter' : dayChange(entry.mean, entry.dayAgo)}
                    empty=""
                  />
                ))}
                <Figure
                  label="Günstigste Zeit"
                  value={average.data.cheapestHour}
                  previous={null}
                  format={(hour) => `${hour} bis ${hour + 1} Uhr`}
                  note={average.data.cheapestHour === null ? undefined : 'im Schnitt der letzten 14 Tage'}
                  empty="Dafür braucht die Seite erst drei volle Tage an Messwerten"
                />
              </Figures>
            </Block>
            <Block
              title={`Verlauf ${names[fuel]}`}
              hint="in Cent je Liter"
              action={
                <Segmented
                  label="Zeitraum"
                  value={days}
                  onChange={setDays}
                  options={[
                    { value: '2', label: '48 Std.' },
                    { value: '7', label: '7 Tage' },
                    { value: '30', label: '30 Tage' },
                  ]}
                />
              }
            >
              <div className="min-h-60">
                {points.length > 1 ? (
                  <Trend
                    zoomed
                    points={points}
                    lines={[{ key: 'price', label: names[fuel], ink: 1 }]}
                    format={(value) => (Number.isInteger(value) ? String(value) : oneDecimal(value))}
                    summary={`Durchschnittspreis ${names[fuel]}`}
                  />
                ) : (
                  <p className="py-6 text-sm text-dim">Der Verlauf wächst mit der Zeit. Alle zehn Minuten kommt ein Wert dazu.</p>
                )}
              </div>
              {points.length > 1 && (
                <p className="mt-2 text-xs text-faint">Die Achse beginnt nicht bei null, damit man die Schwankungen sieht.</p>
              )}
            </Block>
          </>
        )}
      </div>
      <Origin answer={average.answer}>Angaben ohne Gewähr, es zählt der Preis an der Säule.</Origin>
    </Page>
  )
}

function dayChange(now: number, before: number) {
  const cents = Math.round((now - before) * 1000) / 10
  if (Math.abs(cents) < 0.1) return 'wie gestern um diese Zeit'
  return `${oneDecimal(Math.abs(cents))} Cent ${cents > 0 ? 'mehr' : 'weniger'} als gestern`
}
