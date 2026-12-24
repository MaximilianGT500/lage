import { useState, type ReactNode } from 'react'
import { namesOf } from '../../shared/states.ts'
import type { MapData, SourceId, Warning } from '../../shared/types.ts'
import { useData } from '../lib/data.ts'
import { cn } from '../lib/cn.ts'
import { degrees, number, oneDecimal, relative, speed } from '../lib/format.ts'
import { useTitle } from '../lib/hooks.ts'
import { href } from '../lib/route.ts'
import { persisted, useStore } from '../lib/store.ts'
import { ButtonLink } from '../ui/button.tsx'
import { Switch } from '../ui/controls.tsx'
import { DetailSection } from '../ui/details.tsx'
import { TopBar } from '../ui/shell.tsx'
import { LoadError } from '../ui/state.tsx'
import { GermanyMap, outline, project } from './map.tsx'
import { severityNames } from './marks.tsx'
import { skyNames } from './sky.tsx'

type Layer = 'warnings' | 'closures' | 'gauges' | 'quakes' | 'cities' | 'air'
const behind: Record<Layer, SourceId> = {
  warnings: 'warnings',
  closures: 'traffic',
  gauges: 'water',
  quakes: 'quakes',
  cities: 'weather',
  air: 'air',
}
const standard: Record<Layer, boolean> = { warnings: true, closures: true, gauges: true, quakes: true, cities: false, air: true }
const layers = persisted<Partial<Record<Layer, boolean>>>('map-layers', standard)

interface Selection {
  title: string
  text: string
  link?: { href: string; label: string }
}

const Sample = ({ children }: { children: ReactNode }) => (
  <svg viewBox="0 0 16 16" className="size-4 shrink-0" aria-hidden="true">
    {children}
  </svg>
)

const nudge: Record<string, [number, number]> = { Berlin: [10, -6], Potsdam: [-8, 6], Wiesbaden: [0, -9], Mainz: [0, 9] }
const cross = (x: number, y: number, size: number) =>
  `M${x - size} ${y - size}L${x + size} ${y + size}M${x + size} ${y - size}L${x - size} ${y + size}`

export function MapPage() {
  useTitle('Karte')
  const { data, error, reload } = useData<MapData>('/data/map')
  const warnings = useData<Warning[]>('/data/warnings')
  const shown = { ...standard, ...useStore(layers) }
  const [selected, setSelected] = useState<Selection | null>(null)
  const texts = new Map(warnings.data?.map((warning) => [warning.id, warning]))
  const pick = (selection: Selection) => ({ onPointerEnter: () => setSelected(selection), onPointerDown: () => setSelected(selection) })

  const toggles: { layer: Layer; label: string; total: number; sample: ReactNode }[] = [
    {
      layer: 'warnings',
      label: 'Warngebiete',
      total: data?.warnings.length ?? 0,
      sample: <rect x="2" y="2" width="12" height="12" rx="3" className="fill-amber/25 stroke-amber" />,
    },
    {
      layer: 'closures',
      label: 'Vollsperrungen',
      total: data?.closures.length ?? 0,
      sample: <path d={cross(8, 8, 4.5)} strokeWidth="2.500" strokeLinecap="round" className="stroke-fg" />,
    },
    {
      layer: 'gauges',
      label: 'Pegel über oder unter normal',
      total: data?.gauges.filter((gauge) => gauge.state !== 'normal').length ?? 0,
      sample: <path d="M8 2c3 4 4.500 6 4.500 8a4.500 4.500 0 0 1-9 0C3.500 8 5 6 8 2Z" className="fill-blue" />,
    },
    {
      layer: 'air',
      label: 'Schlechte Luft',
      total: data?.air.length ?? 0,
      sample: <rect x="4" y="4" width="8" height="8" rx="1.500" transform="rotate(45 8 8)" className="fill-red" />,
    },
    {
      layer: 'cities',
      label: 'Temperaturen',
      total: data?.cities.length ?? 0,
      sample: (
        <text x="8" y="12" textAnchor="middle" className="fill-fg text-2xs">
          °C
        </text>
      ),
    },
    {
      layer: 'quakes',
      label: 'Erdbeben, 30 Tage',
      total: data?.quakes.length ?? 0,
      sample: (
        <>
          <circle cx="8" cy="8" r="6" fill="none" className="stroke-purple" strokeWidth="1.500" />
          <circle cx="8" cy="8" r="1.500" className="fill-purple" />
        </>
      ),
    },
  ]

  return (
    <main className="flex min-h-0 flex-1 flex-col">
      <TopBar>
        <h1 className="text-base font-semibold tracking-tight">Karte</h1>
      </TopBar>
      {error && !data ? (
        <LoadError className="flex-1" body={error.message} retry={reload} />
      ) : (
        <div className="scroll-area relative flex min-h-0 flex-1 flex-col lg:flex-row lg:overflow-hidden">
          <div className="flex min-h-0 min-w-0 items-center justify-center p-4 max-lg:shrink-0 lg:flex-1 lg:p-6">
            <GermanyMap
              label={
                data
                  ? `Karte von Deutschland mit ${
                      toggles
                        .filter((toggle) => !data.missing.includes(behind[toggle.layer]))
                        .map((toggle) => `${toggle.total} ${toggle.label}`)
                        .join(', ') || 'gerade keinen Daten'
                    }. Dieselben Daten stehen als Listen auf den Seiten Warnungen, Autobahnen, Pegel, Luft, Wetter und Strahlung.`
                  : 'Karte wird geladen'
              }
              className="max-w-xl lg:h-full lg:max-h-full lg:w-auto lg:max-w-full"
            >
              {shown.warnings &&
                data?.warnings.map((shape) => {
                  const warning = texts.get(shape.id)
                  return (
                    <path
                      key={shape.id}
                      d={outline(shape.rings)}
                      strokeWidth="1"
                      vectorEffect="non-scaling-stroke"
                      className={cn(
                        'cursor-pointer',
                        shape.severity >= 3 ? 'fill-red/30 stroke-red hover:fill-red/50' : 'fill-amber/20 stroke-amber hover:fill-amber/40',
                      )}
                      {...pick({
                        title: warning?.title ?? 'Warnung',
                        text: `Stufe ${severityNames[shape.severity]}${warning?.states.length ? `, ${namesOf(warning.states).join(', ')}` : ''}`,
                        link: { href: href(`/warnungen/${encodeURIComponent(shape.id)}`), label: 'Warnung öffnen' },
                      })}
                    />
                  )
                })}
              {shown.air &&
                data?.air.map((station) => {
                  const [x, y] = project(station.lng, station.lat)
                  return (
                    <g
                      key={station.id}
                      transform={`translate(${x.toFixed(1)} ${y.toFixed(1)})`}
                      className="cursor-pointer"
                      {...pick({
                        title: station.name,
                        text: station.level === 4 ? 'Sehr schlechte Luft' : 'Schlechte Luft',
                        link: { href: href('/luft', { q: station.city }), label: 'Messwerte zeigen' },
                      })}
                    >
                      <circle r="11" fill="transparent" />
                      <rect x="-5" y="-5" width="10" height="10" rx="1.500" transform="rotate(45)" className="fill-red stroke-bg" />
                    </g>
                  )
                })}
              {shown.gauges &&
                data?.gauges
                  .filter((gauge) => gauge.state !== 'normal')
                  .map((gauge) => {
                    const [x, y] = project(gauge.lng, gauge.lat)
                    return (
                      <g
                        key={gauge.id}
                        transform={`translate(${x.toFixed(1)} ${y.toFixed(1)})`}
                        className="cursor-pointer"
                        {...pick({
                          title: `${gauge.name}, ${gauge.water}`,
                          text: `${number(gauge.value)} ${gauge.unit}, ${{ low: 'niedrig', high: 'hoch', extreme: 'sehr hoch', normal: 'normal', unknown: '' }[gauge.state]}`,
                          link: { href: href('/pegel', { q: gauge.water }), label: 'Pegel zeigen' },
                        })}
                      >
                        <circle r="13" fill="transparent" />
                        <path
                          d="M0-9c4 5 6 8 6 11a6 6 0 0 1-12 0c0-3 2-6 6-11Z"
                          className={cn(
                            'stroke-bg',
                            gauge.state === 'extreme' ? 'fill-red' : gauge.state === 'high' ? 'fill-amber' : 'fill-blue',
                          )}
                        />
                      </g>
                    )
                  })}
              {shown.quakes &&
                data?.quakes.map((quake) => {
                  const [x, y] = project(quake.lng, quake.lat)
                  return (
                    <g
                      key={quake.id}
                      transform={`translate(${x.toFixed(1)} ${y.toFixed(1)})`}
                      className="cursor-pointer"
                      {...pick({
                        title: `Erdbeben der Stärke ${oneDecimal(quake.magnitude)}`,
                        text: `${quake.place}, ${relative(quake.at)}`,
                        link: { href: '/umwelt', label: 'Alle Beben' },
                      })}
                    >
                      <circle r={Math.max(6, quake.magnitude * 4)} fill="transparent" strokeWidth="1.500" className="stroke-purple" />
                      <circle r="1.800" className="fill-purple" />
                    </g>
                  )
                })}
              {shown.cities &&
                data?.cities.map((city) => {
                  const [left, top] = project(city.lng, city.lat)
                  const [x, y] = [left + (nudge[city.city]?.[0] ?? 0), top + (nudge[city.city]?.[1] ?? 0)]
                  return (
                    city.temperature !== null && (
                      <g
                        key={city.city}
                        transform={`translate(${x.toFixed(1)} ${y.toFixed(1)})`}
                        className="cursor-pointer"
                        {...pick({
                          title: `${city.city}, ${degrees(city.temperature)}`,
                          text: [skyNames[city.sky], city.gust !== null && `Böen bis ${speed(city.gust)}`].filter(Boolean).join(', '),
                          link: { href: '/wetter', label: 'Wetter zeigen' },
                        })}
                      >
                        <rect x="-17" y="-11" width="34" height="22" rx="4" className="fill-bg stroke-line-strong" />
                        <text y="4.500" textAnchor="middle" className="fill-fg text-sm font-medium tabular-nums">
                          {Math.round(city.temperature) || 0}°
                        </text>
                      </g>
                    )
                  )
                })}
              {shown.closures &&
                data?.closures.map((closure) => {
                  const [x, y] = project(closure.lng, closure.lat)
                  return (
                    <g
                      key={closure.id}
                      transform={`translate(${x.toFixed(1)} ${y.toFixed(1)})`}
                      className="cursor-pointer"
                      {...pick({
                        title: `${closure.road} gesperrt`,
                        text: `${closure.title}, ${closure.direction}`,
                        link: { href: href('/verkehr', { q: closure.road }), label: 'Sperrungen zeigen' },
                      })}
                    >
                      <circle r="12" fill="transparent" />
                      <path d={cross(0, 0, 5)} strokeWidth="6" strokeLinecap="round" className="stroke-bg" />
                      <path d={cross(0, 0, 5)} strokeWidth="2.500" strokeLinecap="round" className="stroke-fg" />
                    </g>
                  )
                })}
            </GermanyMap>
          </div>
          <aside aria-label="Ebenen" className="shrink-0 border-t lg:w-80 lg:border-t-0 lg:border-l">
            <DetailSection title="Auswahl">
              <div className="min-h-22" role="status">
                {selected ? (
                  <>
                    <p className="text-sm font-medium text-pretty">{selected.title}</p>
                    <p className="mt-1 text-sm text-pretty text-dim">{selected.text}</p>
                    {selected.link && (
                      <ButtonLink size="sm" href={selected.link.href} className="mt-3">
                        {selected.link.label}
                      </ButtonLink>
                    )}
                  </>
                ) : (
                  <p className="text-sm text-dim">Zeig oder tipp auf etwas in der Karte.</p>
                )}
              </div>
            </DetailSection>
            <DetailSection title="Ebenen">
              {toggles.map(({ layer, label, total, sample }) => (
                <div key={layer} className="flex min-h-10 items-center gap-3 text-sm">
                  <Sample>{sample}</Sample>
                  <span className="min-w-0 flex-1 truncate">{label}</span>
                  <span className="text-xs text-faint tabular-nums">
                    {data?.missing.includes(behind[layer]) ? 'Keine Daten' : number(total)}
                  </span>
                  <Switch label={label} checked={shown[layer]} onChange={(next) => layers.set({ ...shown, [layer]: next })} />
                </div>
              ))}
            </DetailSection>
            <DetailSection title="Farben">
              <p className="text-xs text-pretty text-dim">
                Gelb steht für geringe und mittlere, Rot für schwere und extreme Warnungen. Blaue Tropfen sind niedrige Pegel, rote Rauten
                Messstellen mit schlechter Luft.
              </p>
            </DetailSection>
          </aside>
        </div>
      )}
    </main>
  )
}
