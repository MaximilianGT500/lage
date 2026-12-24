import { ArrowDownRight, ArrowUpRight, Minus } from 'lucide-react'
import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent, type ReactNode } from 'react'
import { cn } from '../lib/cn.ts'
import { count, number, percent } from '../lib/format.ts'
import { Tip } from './tooltip.tsx'

const ink = { 1: 'var(--color-chart-1)', 2: 'var(--color-chart-2)' } as const
const weekdays = ['Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag', 'Sonntag']

function useWidth() {
  const ref = useRef<HTMLDivElement>(null)
  const [width, setWidth] = useState(0)
  useEffect(() => {
    if (!ref.current) return
    const observer = new ResizeObserver(([entry]) => setWidth(Math.floor(entry!.contentRect.width)))
    observer.observe(ref.current)
    return () => observer.disconnect()
  }, [])
  return [ref, width] as const
}

export interface Point {
  label: string
  tick: string
  values: Record<string, number | null>
}

export interface Series {
  key: string
  label: string
  ink: keyof typeof ink
}

function scale(min: number, max: number) {
  const span = max - min
  const step = [1, 2, 5, 10, 20, 25, 50, 100, 200, 250, 500, 1000, 2000, 5000].find((size) => span / size <= 4) ?? Math.ceil(span / 4)
  const bottom = Math.floor(min / step) * step
  const top = Math.max(bottom + step, Math.ceil(max / step) * step)
  return { top, bottom, ticks: Array.from({ length: Math.round((top - bottom) / step) + 1 }, (_, index) => bottom + index * step) }
}

const HEIGHT = 240
const PAD = { top: 12, right: 12, bottom: 26, left: 34 }

const at = (point: Point, key: string) => point.values[key] ?? 0
const known = (point: Point, key: string) => typeof point.values[key] === 'number'

interface TrendProps {
  points: Point[]
  lines: Series[]
  filled?: boolean
  zoomed?: boolean
  format?: (value: number) => string
  summary?: string
}

export function Trend({ points, lines, filled, zoomed, format = number, summary: spoken }: TrendProps) {
  const [ref, width] = useWidth()
  const [active, setActive] = useState<number | null>(null)
  const values = points.flatMap((point) => lines.filter((line) => known(point, line.key)).map((line) => at(point, line.key)))
  const max = zoomed && values.length ? Math.max(...values) : Math.max(1, ...values)
  const min = zoomed && values.length ? Math.min(...values) : Math.min(0, ...values)
  const { top, bottom, ticks } = scale(min, max)
  const inner = Math.max(1, width - PAD.left - PAD.right)
  const x = (index: number) => PAD.left + (points.length > 1 ? (index / (points.length - 1)) * inner : inner / 2)
  const y = (value: number) => PAD.top + (1 - (value - bottom) / (top - bottom)) * (HEIGHT - PAD.top - PAD.bottom)
  const marks = points.flatMap((entry, index) => (entry.tick ? [index] : []))
  const every = Math.max(1, Math.ceil(marks.length / Math.max(2, Math.floor(inner / 76))))
  const point = active === null ? null : points[active]
  const track = (event: PointerEvent<SVGSVGElement>) => {
    const left = event.clientX - event.currentTarget.getBoundingClientRect().left - PAD.left
    setActive(Math.max(0, Math.min(points.length - 1, Math.round((left / inner) * (points.length - 1)))))
  }
  const step = (event: KeyboardEvent) => {
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return
    event.preventDefault()
    const from = active ?? (event.key === 'ArrowLeft' ? points.length : -1)
    setActive(Math.max(0, Math.min(points.length - 1, from + (event.key === 'ArrowLeft' ? -1 : 1))))
  }
  const total = (key: string) => (filled ? at(points.at(-1)!, key) : points.reduce((sum, entry) => sum + at(entry, key), 0))
  const summary = spoken ?? lines.map((line) => `${line.label}: ${number(total(line.key))}`).join(', ')
  return (
    <div>
      {lines.length > 1 && (
        <ul className="mb-3 flex gap-5 text-sm text-dim">
          {lines.map((line) => (
            <li key={line.key} className="flex items-center gap-2">
              <span className="h-0.5 w-4 rounded-full" style={{ background: ink[line.ink] }} />
              {line.label}
            </li>
          ))}
        </ul>
      )}
      <div ref={ref} className="relative" style={{ height: HEIGHT }}>
        {width > 0 && (
          <svg
            width={width}
            height={HEIGHT}
            role="img"
            aria-label={`Verlauf. ${summary}. Mit den Pfeiltasten durch die Werte gehen.`}
            tabIndex={0}
            onPointerMove={track}
            onPointerDown={track}
            onPointerLeave={() => setActive(null)}
            onBlur={() => setActive(null)}
            onKeyDown={step}
            className="touch-pan-y rounded-md"
          >
            {ticks.map((tick) => (
              <g key={tick}>
                <line x1={PAD.left} x2={width - PAD.right} y1={y(tick)} y2={y(tick)} stroke="var(--color-line)" />
                <text x={PAD.left - 8} y={y(tick) + 4} textAnchor="end" className="fill-faint text-2xs tabular-nums">
                  {number(tick)}
                </text>
              </g>
            ))}
            {marks.map(
              (index, order) =>
                order % every === 0 &&
                x(index) < width - PAD.right - 14 && (
                  <text key={index} x={x(index)} y={HEIGHT - 6} textAnchor={index ? 'middle' : 'start'} className="fill-faint text-2xs">
                    {points[index]!.tick}
                  </text>
                ),
            )}
            {filled &&
              lines.map((line) => (
                <path
                  key={line.key}
                  d={`M${x(0)},${y(bottom)} ${points.map((entry, index) => `L${x(index)},${y(at(entry, line.key))}`).join(' ')} L${x(points.length - 1)},${y(bottom)}Z`}
                  fill={ink[line.ink]}
                  fillOpacity="0.1"
                />
              ))}
            {active !== null && <line x1={x(active)} x2={x(active)} y1={PAD.top} y2={y(bottom)} stroke="var(--color-dim)" />}
            {lines.map((line) => (
              <polyline
                key={line.key}
                points={points
                  .flatMap((entry, index) => (known(entry, line.key) ? [`${x(index)},${y(at(entry, line.key))}`] : []))
                  .join(' ')}
                fill="none"
                stroke={ink[line.ink]}
                strokeWidth="2"
                strokeLinejoin="round"
                strokeLinecap="round"
              />
            ))}
            {(active !== null || points.length === 1) &&
              lines
                .filter((line) => known(points[active ?? 0]!, line.key))
                .map((line) => {
                  const index = active ?? 0
                  return (
                    <circle
                      key={line.key}
                      cx={x(index)}
                      cy={y(at(points[index]!, line.key))}
                      r="4.5"
                      fill={ink[line.ink]}
                      stroke="var(--color-bg)"
                      strokeWidth="2"
                    />
                  )
                })}
          </svg>
        )}
        {point && active !== null && (
          <div
            role="status"
            className="popup pointer-events-none absolute top-2 z-10 min-w-36 px-3 py-2 text-xs"
            style={x(active) > width / 2 ? { right: width - x(active) + 12 } : { left: x(active) + 12 }}
          >
            <p className="mb-1.5 text-dim">{point.label}</p>
            {lines.map((line) => (
              <p key={line.key} className="flex items-center gap-2">
                <span className="size-2 rounded-full" style={{ background: ink[line.ink] }} />
                <span className="flex-1 text-dim">{line.label}</span>
                <span className="font-medium tabular-nums">{known(point, line.key) ? format(at(point, line.key)) : 'offen'}</span>
              </p>
            ))}
          </div>
        )}
      </div>
      <div className="sr-only">
        <table>
          <caption>Verlauf als Tabelle</caption>
          <thead>
            <tr>
              <th>Zeitraum</th>
              {lines.map((line) => (
                <th key={line.key}>{line.label}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {points.map((entry) => (
              <tr key={entry.label}>
                <th>{entry.label}</th>
                {lines.map((line) => (
                  <td key={line.key}>{known(entry, line.key) ? format(at(entry, line.key)) : 'offen'}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}

const heat = Array.from({ length: 7 }, (_, step) => `var(--color-heat-${step})`)

interface HeatmapProps {
  data: number[][]
  label: string
  one: string
  many: string
}

export function Heatmap({ data, label, one, many }: HeatmapProps) {
  const [active, setActive] = useState<{ row: number; hour: number } | null>(null)
  const max = Math.max(1, ...data.flat())
  const level = (value: number) => (value === 0 ? 0 : Math.min(heat.length - 1, 1 + Math.floor((value / max) * (heat.length - 1.01))))
  const value = active ? (data[active.row]?.[active.hour] ?? 0) : 0
  const move = (event: KeyboardEvent) => {
    const moves: Record<string, [number, number]> = { ArrowLeft: [0, -1], ArrowRight: [0, 1], ArrowUp: [-1, 0], ArrowDown: [1, 0] }
    const step = moves[event.key]
    if (!step) return
    event.preventDefault()
    const from = active ?? { row: 0, hour: 8 }
    setActive({ row: (from.row + step[0] + 7) % 7, hour: (from.hour + step[1] + 24) % 24 })
  }
  return (
    <div>
      <div
        role="img"
        tabIndex={0}
        aria-label={`${label} nach Wochentag und Stunde. Mit den Pfeiltasten durch die Felder gehen.`}
        onKeyDown={move}
        onBlur={() => setActive(null)}
        onPointerLeave={() => setActive(null)}
        className="grid grid-cols-[1.75rem_repeat(24,minmax(0,1fr))] gap-[2px] rounded-md"
      >
        {data.map((hours, row) => [
          <span key={`d${row}`} className="flex items-center text-2xs text-faint">
            {weekdays[row]!.slice(0, 2)}
          </span>,
          ...hours.map((entry, hour) => (
            <span
              key={`${row}-${hour}`}
              onPointerEnter={() => setActive({ row, hour })}
              onPointerDown={() => setActive({ row, hour })}
              className={cn('h-5.5 rounded-[3px]', active?.row === row && active.hour === hour && 'ring-2 ring-fg')}
              style={{ background: heat[level(entry)] }}
            />
          )),
        ])}
        <span />
        {Array.from({ length: 24 }, (_, hour) => (
          <span key={hour} className="pt-1 text-center text-2xs text-faint tabular-nums">
            {hour % 6 === 0 ? hour : ''}
          </span>
        ))}
      </div>
      <p className="mt-2 flex min-h-5 items-center justify-between gap-4 text-xs text-dim" role="status">
        <span>
          {active
            ? `${weekdays[active.row]}, ${active.hour} bis ${active.hour + 1} Uhr: ${count(value, one, many)}`
            : 'Zeig auf ein Feld für die genaue Zahl.'}
        </span>
        <span className="flex items-center gap-1.5" aria-hidden="true">
          wenig
          {heat.slice(1).map((color) => (
            <span key={color} className="size-2.5 rounded-[2px]" style={{ background: color }} />
          ))}
          viel
        </span>
      </p>
    </div>
  )
}

export interface BarRow {
  key: string
  label: ReactNode
  value: number
  hint?: string
  wrap?: (content: ReactNode) => ReactNode
}

export function Bars({ rows, empty, format = number }: { rows: BarRow[]; empty: string; format?: (value: number) => string }) {
  const max = Math.max(1, ...rows.map((row) => row.value))
  if (!rows.some((row) => row.value > 0)) return <p className="py-6 text-sm text-dim">{empty}</p>
  return (
    <ul className="flex flex-col">
      {rows.map((row) => {
        const content = (
          <span
            className="grid min-h-8 w-full touch:min-h-10 grid-cols-[minmax(6rem,38%)_minmax(0,1fr)_auto] items-center gap-3 text-sm"
            title={row.hint}
          >
            <span className="flex min-w-0 items-center gap-2 truncate">{row.label}</span>
            <span className="h-2">
              <span
                className="block h-full rounded-r-[4px]"
                style={{ width: `${(row.value / max) * 100}%`, minWidth: row.value ? 3 : 0, background: ink[1] }}
              />
            </span>
            <span className="min-w-8 text-right text-dim tabular-nums">{format(row.value)}</span>
          </span>
        )
        return <li key={row.key}>{row.wrap ? row.wrap(content) : content}</li>
      })}
    </ul>
  )
}

export const Figures = ({ children }: { children: ReactNode }) => <dl className="grid grid-cols-2 border-y lg:grid-cols-4">{children}</dl>

interface FigureProps {
  label: string
  value: number | null
  previous: number | null
  format: (value: number) => ReactNode
  better?: 'more' | 'less'
  empty: string
  points?: boolean
  note?: ReactNode
}

export function Figure({ label, value, previous, format, better, empty, points, note }: FigureProps) {
  const change =
    value === null || previous === null ? null : points ? value - previous : previous === 0 ? null : (value - previous) / previous
  const flat = change !== null && Math.abs(change) < 0.005
  const good = change === null || flat || !better ? null : better === 'more' ? change > 0 : change < 0
  const Icon = flat ? Minus : change !== null && change > 0 ? ArrowUpRight : ArrowDownRight
  return (
    <div className="min-w-0 border-line py-4 max-lg:odd:pr-4 max-lg:even:border-l max-lg:even:pl-4 max-lg:[&:nth-child(n+3)]:border-t lg:border-l lg:px-5 lg:[&:nth-child(4n+1)]:border-l-0 lg:[&:nth-child(4n+1)]:pl-0 lg:[&:nth-child(n+5)]:border-t">
      <dt className="text-sm text-dim">{label}</dt>
      <dd className="mt-1 text-xl font-semibold whitespace-nowrap tabular-nums">
        {value === null ? (
          <Tip label={empty}>
            <span className="text-faint">–</span>
          </Tip>
        ) : (
          format(value)
        )}
      </dd>
      <dd
        className={cn(
          'mt-0.5 flex h-5 items-center gap-1 text-xs tabular-nums',
          good === null || note ? 'text-faint' : good ? 'text-green' : 'text-red',
        )}
      >
        {note && <span className="truncate">{note}</span>}
        {!note && change !== null && (
          <Tip label={<>Zeitraum davor: {format(previous!)}</>}>
            <span className="flex items-center gap-1">
              <Icon className="size-3.5" aria-hidden="true" />
              {flat ? 'unverändert' : points ? count(Math.round(Math.abs(change) * 100), 'Punkt', 'Punkte') : percent(Math.abs(change))}
              <span className="sr-only">{change > 0 ? 'mehr' : 'weniger'} als davor</span>
            </span>
          </Tip>
        )}
      </dd>
    </div>
  )
}

export const Block = ({
  title,
  hint,
  action,
  className,
  children,
}: {
  title: string
  hint?: string
  action?: ReactNode
  className?: string
  children: ReactNode
}) => (
  <section className={cn('min-w-0 border-t pt-5', className)}>
    <div className="mb-4 flex min-h-7 flex-wrap items-center justify-between gap-x-4 gap-y-3">
      <h2 className="text-base font-semibold tracking-tight">
        {title}
        {hint && <span className="ml-2 font-normal text-faint">{hint}</span>}
      </h2>
      {action}
    </div>
    {children}
  </section>
)
