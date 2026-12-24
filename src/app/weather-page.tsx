import { useState } from 'react'
import { stateNames } from '../../shared/states.ts'
import type { Avalanches, CityWeather, PlaceWeather, Uv, WeatherHour } from '../../shared/types.ts'
import { useData } from '../lib/data.ts'
import { cn } from '../lib/cn.ts'
import { dayText, degrees, hourLabel, hourOf, millimeters, number, oneDecimal, speed } from '../lib/format.ts'
import { useTitle } from '../lib/hooks.ts'
import { Badge, type Tone } from '../ui/badge.tsx'
import { Bars, Block, Figure, Figures, Trend } from '../ui/chart.tsx'
import { Segmented } from '../ui/controls.tsx'
import { Time } from '../ui/marks.tsx'
import { Page } from '../ui/shell.tsx'
import { External, Fetched, Gate, Loading, Origin, RowsLoading, Stale, Table } from './parts.tsx'
import { PlaceField, usePlace } from './place.tsx'
import { skyNames, SkyWord } from './sky.tsx'

type Metric = 'temperature' | 'rain' | 'gust'

const metrics: Record<
  Metric,
  { label: string; hint: string; read: (hour: WeatherHour) => number | null; format: (value: number) => string }
> = {
  temperature: { label: 'Temperatur', hint: 'in °C', read: (hour) => hour.temperature, format: (value) => `${oneDecimal(value)} °C` },
  rain: { label: 'Niederschlag', hint: 'in mm je Stunde', read: (hour) => hour.rain, format: millimeters },
  gust: { label: 'Windböen', hint: 'in km/h', read: (hour) => hour.gust, format: speed },
}

function Forecast({ weather }: { weather: PlaceWeather }) {
  const [metric, setMetric] = useState<Metric>('temperature')
  const { label, hint, read, format } = metrics[metric]
  const [day] = weather.days
  const now = weather.now ?? weather.hours[0] ?? null
  return (
    <div className="flex flex-col gap-10">
      <div>
        <Figures>
          <Figure
            label="Gerade"
            value={now?.temperature ?? null}
            previous={null}
            format={degrees}
            note={now ? skyNames[now.sky] : undefined}
            empty="Dafür gibt es gerade keinen Messwert"
          />
          <Figure
            label="Heute"
            value={day?.high ?? null}
            previous={null}
            format={(value) => (day?.low == null ? degrees(value) : `${number(Math.round(day.low))} bis ${degrees(value)}`)}
            note={day ? skyNames[day.sky] : undefined}
            empty="Die Vorhersage fehlt gerade"
          />
          <Figure
            label="Niederschlag heute"
            value={day?.rain ?? null}
            previous={null}
            format={millimeters}
            note={day?.chance == null ? undefined : `zu ${day.chance} % wahrscheinlich`}
            empty="Die Vorhersage fehlt gerade"
          />
          <Figure
            label="Böen heute"
            value={day?.gust ?? null}
            previous={null}
            format={speed}
            note={day?.sunHours == null ? undefined : `${oneDecimal(day.sunHours)} Std. Sonne`}
            empty="Die Vorhersage fehlt gerade"
          />
        </Figures>
        <p className="mt-3 text-xs text-pretty text-faint">
          {weather.station && `Nächste Messstation: ${weather.station}. `}
          <Fetched value={weather.fetchedAt} />
        </p>
      </div>
      <Block
        title="Nächste 48 Stunden"
        hint={hint}
        action={
          <Segmented
            label="Messgröße"
            value={metric}
            onChange={setMetric}
            options={[
              { value: 'temperature', label: 'Temperatur' },
              { value: 'rain', label: 'Regen' },
              { value: 'gust', label: 'Wind' },
            ]}
          />
        }
      >
        <div className="min-h-60">
          {weather.hours.length > 1 && (
            <Trend
              filled={metric === 'rain'}
              zoomed={metric === 'temperature'}
              points={weather.hours.map((hour) => ({ label: hourLabel(hour.at), tick: hourOf(hour.at), values: { value: read(hour) } }))}
              lines={[{ key: 'value', label, ink: 1 }]}
              format={format}
              summary={`${label} für ${weather.place.name}`}
            />
          )}
        </div>
      </Block>
      <Block title="Die nächsten Tage">
        <Table
          head={
            <>
              <span className="w-36">Tag</span>
              <span className="flex-1">Himmel</span>
              <span className="w-28 text-right">Temperatur</span>
              <span className="w-28 text-right">Niederschlag</span>
              <span className="w-24 text-right">Böen</span>
              <span className="w-24 text-right">Sonne</span>
            </>
          }
        >
          {weather.days.map((entry) => (
            <li key={entry.day} className="flex min-h-11 items-center gap-4 border-b text-sm">
              <span className="w-24 shrink-0 truncate font-medium md:w-36">{dayText(entry.day)}</span>
              <SkyWord sky={entry.sky} short className="flex-1 text-dim" />
              <span className="w-24 shrink-0 text-right tabular-nums md:w-28">
                {entry.low === null || entry.high === null ? '–' : `${number(Math.round(entry.low))} bis ${degrees(entry.high)}`}
              </span>
              <span className="w-14 shrink-0 text-right text-dim tabular-nums md:w-28">{millimeters(entry.rain)}</span>
              <span className="hidden w-24 text-right text-dim tabular-nums md:block">{entry.gust === null ? '–' : speed(entry.gust)}</span>
              <span className="hidden w-24 text-right text-dim tabular-nums md:block">
                {entry.sunHours === null ? '–' : `${oneDecimal(entry.sunHours)} Std.`}
              </span>
            </li>
          ))}
        </Table>
      </Block>
    </div>
  )
}

const dangers: Record<number, { label: string; tone: Tone }> = {
  1: { label: 'Gering', tone: 'gray' },
  2: { label: 'Mäßig', tone: 'gray' },
  3: { label: 'Erheblich', tone: 'amber' },
  4: { label: 'Groß', tone: 'red' },
  5: { label: 'Sehr groß', tone: 'red' },
}

export function WeatherPage() {
  useTitle('Wetter')
  const { code: wanted, name: found, remembered, pick } = usePlace('/wetter')
  const code = wanted ?? remembered?.code
  const name = wanted ? found : remembered?.name
  const place = useData<PlaceWeather>(code ? `/data/forecast?code=${code}` : null)
  const cities = useData<CityWeather[]>('/data/weather')
  const uv = useData<Uv>('/data/uv')
  const avalanches = useData<Avalanches>('/data/avalanches')
  const strongest = Math.max(0, ...(uv.data?.cities.map((city) => city.values[0]) ?? []))
  return (
    <Page title="Wetter" description="Messwerte und Vorhersage des Deutschen Wetterdienstes für jeden Ort.">
      <div className="mb-8 flex flex-wrap items-center gap-2">
        <PlaceField code={code} name={name} onPick={pick} />
        {!code && <p className="text-sm text-dim">Such deinen Ort, dann steht hier seine Vorhersage.</p>}
      </div>
      <div className="flex flex-col gap-10">
        {code && (
          <Gate data={place.data} error={place.error} reload={place.reload} loading={<Loading rows={5} />}>
            {(weather) => <Forecast weather={weather} />}
          </Gate>
        )}
        <Block title="In den Landeshauptstädten" hint="gemessen">
          <Stale answer={cities.answer} />
          <Gate data={cities.data} error={cities.error} reload={cities.reload} loading={<RowsLoading rows={8} />}>
            {(rows) => (
              <Table
                head={
                  <>
                    <span className="w-60">Stadt</span>
                    <span className="flex-1">Himmel</span>
                    <span className="w-24 text-right">Temperatur</span>
                    <span className="w-24 text-right">Böen</span>
                    <span className="w-28 text-right">Letzte Stunde</span>
                    <span className="w-16 text-right">Zeit</span>
                  </>
                }
              >
                {rows.map((city) => (
                  <li key={city.city} className="flex min-h-11 items-center gap-4 border-b text-sm">
                    <span className="w-28 shrink-0 truncate font-medium md:w-60">
                      {city.city}
                      {stateNames[city.state] !== city.city && (
                        <span className="ml-2 font-normal text-faint max-md:hidden">{stateNames[city.state]}</span>
                      )}
                    </span>
                    <SkyWord sky={city.sky} night={city.night} className="flex-1 text-dim" />
                    <span className="w-14 shrink-0 text-right tabular-nums md:w-24">
                      {city.temperature === null ? '–' : degrees(city.temperature)}
                    </span>
                    <span className="hidden w-24 text-right text-dim tabular-nums md:block">
                      {city.gust === null ? '–' : speed(city.gust)}
                    </span>
                    <span className={cn('hidden w-28 text-right tabular-nums md:block', city.rain ? 'text-dim' : 'text-faint')}>
                      {city.rain ? millimeters(city.rain) : 'trocken'}
                    </span>
                    <Time value={city.measuredAt} className="hidden w-16 text-right text-xs text-faint md:block" />
                  </li>
                ))}
              </Table>
            )}
          </Gate>
        </Block>
        <Block title="Lawinengefahr in Bayern" hint={avalanches.data?.regions.length ? dayText(avalanches.data.day) : undefined}>
          <Gate small data={avalanches.data} error={avalanches.error} reload={avalanches.reload} loading={<RowsLoading rows={5} />}>
            {({ regions }) =>
              regions.length ? (
                <ul className="-mt-2 grid grid-cols-1 gap-x-10 lg:grid-cols-2">
                  {regions.map((region) => (
                    <li key={region.id} className="flex min-h-11 items-center gap-3 border-b text-sm">
                      <span className="min-w-0 flex-1 truncate">{region.name}</span>
                      <span className="text-xs text-faint">
                        {region.high === region.low ? 'in jeder Höhe' : `weiter unten ${region.low}`}
                      </span>
                      <Badge tone={dangers[region.level]?.tone}>{`${region.level} ${dangers[region.level]?.label ?? ''}`}</Badge>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-sm text-dim">Außerhalb des Winters gibt es keinen Lagebericht.</p>
              )
            }
          </Gate>
          <p className="mt-3 text-xs text-pretty text-faint">
            Fünf Stufen von gering bis sehr groß. Quelle:{' '}
            <External href="https://lawinenwarndienst.bayern.de">Lawinenwarndienst Bayern</External>.
          </p>
        </Block>
        <Block title="UV-Index" hint={uv.data ? dayText(uv.data.day) : undefined}>
          <Gate small data={uv.data} error={uv.error} reload={uv.reload} loading={<RowsLoading rows={2} />}>
            {({ cities: list }) =>
              strongest >= 3 ? (
                <>
                  <Bars
                    empty="Keine Werte."
                    rows={list
                      .toSorted((left, right) => right.values[0] - left.values[0])
                      .slice(0, 8)
                      .map((city) => ({ key: city.city, value: city.values[0], label: <span className="truncate">{city.city}</span> }))}
                  />
                  <p className="mt-3 text-sm text-pretty text-dim">
                    Ab 3 braucht die Haut mittags Schatten, Kleidung und Sonnencreme. Ab 8 bleib über Mittag lieber drinnen.
                  </p>
                </>
              ) : (
                <p className="text-sm text-pretty text-dim">
                  Mehr als <span className="text-fg tabular-nums">{strongest}</span> erwartet der Wetterdienst in keiner von {list.length}{' '}
                  Städten. Bis 2 braucht die Haut keinen Schutz.
                </p>
              )
            }
          </Gate>
        </Block>
      </div>
      <Origin answer={cities.answer} />
    </Page>
  )
}
