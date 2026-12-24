import { useState, type ReactNode } from 'react'
import type { Severity } from '../../shared/types.ts'
import { cn } from '../lib/cn.ts'
import germany from './germany.json'

export const project = (lng: number, lat: number): [number, number] => [(lng - 5.7) * 63.5, (55.15 - lat) * 100]
export const outline = (rings: [number, number][][]) =>
  rings
    .map(
      (ring) =>
        `M${ring
          .map(([lng, lat]) =>
            project(lng, lat)
              .map((value) => value.toFixed(1))
              .join(' '),
          )
          .join('L')}Z`,
    )
    .join('')

const tint = (severity: number) => (severity >= 3 ? 'fill-red/35' : severity >= 1 ? 'fill-amber/25' : 'fill-raised')

interface GermanyMapProps {
  label: string
  severity?: Record<string, number>
  shades?: Record<string, number>
  onState?: (code: string | null) => void
  onPick?: (code: string) => void
  viewBox?: string
  className?: string
  children?: ReactNode
}

export function GermanyMap({
  label,
  severity = {},
  shades,
  onState,
  onPick,
  viewBox = '0 0 602 798',
  className,
  children,
}: GermanyMapProps) {
  const [active, setActive] = useState<string | null>(null)
  const show = (code: string | null) => {
    setActive(code)
    onState?.(code)
  }
  return (
    <svg
      viewBox={viewBox}
      role="img"
      aria-label={label}
      className={cn('block h-auto w-full touch-pan-y', className)}
      onPointerLeave={() => show(null)}
    >
      {germany.map((state) => (
        <path
          key={state.code}
          d={state.path}
          strokeWidth="1"
          vectorEffect="non-scaling-stroke"
          strokeLinejoin="round"
          className={cn(
            'stroke-line-strong transition-colors duration-75',
            !shades && tint(severity[state.code] ?? 0),
            onPick && 'cursor-pointer',
          )}
          style={shades && { fill: `var(--color-heat-${shades[state.code] ?? 0})` }}
          onPointerEnter={() => show(state.code)}
          onClick={onPick && (() => onPick(state.code))}
        />
      ))}
      {onState && active && (
        <path
          d={germany.find((state) => state.code === active)?.path}
          strokeWidth="1.500"
          vectorEffect="non-scaling-stroke"
          className="pointer-events-none fill-none stroke-fg"
        />
      )}
      {children}
    </svg>
  )
}

export function shadesOf(values: Record<string, number>) {
  const all = Object.values(values)
  const least = Math.min(...all)
  const span = Math.max(...all) - least
  return Object.fromEntries(Object.entries(values).map(([code, value]) => [code, span ? 1 + Math.round(((value - least) / span) * 5) : 3]))
}

export const strongestName = (severity: number) =>
  (['Keine Warnung', 'Gering', 'Mittel', 'Schwer', 'Extrem'] as const)[severity as 0 | Severity]
