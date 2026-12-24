import type { Severity, State } from '../../shared/types.ts'
import { cn } from '../lib/cn.ts'
import { LevelMark, StatusMark, type Level, type Shape } from '../ui/marks.tsx'

export const severityNames: Record<Severity, string> = { 1: 'Gering', 2: 'Mittel', 3: 'Schwer', 4: 'Extrem' }
const levels: Record<Severity, Level> = { 1: 1, 2: 2, 3: 3, 4: 'alarm' }

export const stateWords: Record<State, string> = {
  ok: 'Keine Störung bekannt',
  notice: 'Einzelne Meldungen',
  problem: 'Störung',
  unknown: 'Keine Daten',
}
const shapes: Record<Exclude<State, 'problem'>, Shape> = { ok: 'done', notice: 'active', unknown: 'closed' }

export const SeverityIcon = ({ severity, named, className }: { severity: Severity; named?: boolean; className?: string }) => (
  <LevelMark level={levels[severity]} label={named ? `Stufe ${severityNames[severity]}` : undefined} className={className} />
)

export const StateIcon = ({ state, named, className }: { state: State; named?: boolean; className?: string }) =>
  state === 'problem' ? (
    <LevelMark level="alarm" label={named ? stateWords.problem : undefined} className={className} />
  ) : (
    <StatusMark shape={shapes[state]} label={named ? stateWords[state] : undefined} className={className} />
  )

export function LogoMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={cn('size-6', className)} aria-hidden="true" fill="currentColor">
      <path
        fillRule="evenodd"
        d="M8.500 2h7A2.500 2.500 0 0 1 18 4.500v15a2.500 2.500 0 0 1-2.500 2.500h-7A2.500 2.500 0 0 1 6 19.500v-15A2.500 2.500 0 0 1 8.500 2Zm3.700 3.400v1.800H18V5.400Zm2.400 3.800V11H18V9.200ZM12.200 13v1.800H18V13Zm2.400 3.800v1.800H18v-1.800Z"
      />
    </svg>
  )
}

export function GaugeOutline() {
  return (
    <span className="inline-flex h-28 w-14">
      <svg
        viewBox="0 0 56 112"
        className="size-full"
        fill="none"
        strokeWidth="1.500"
        stroke="var(--color-line-strong)"
        strokeLinecap="round"
        aria-hidden="true"
      >
        <rect x="8" y="1" width="40" height="110" rx="8" fill="var(--color-raised)" />
        <path d="M28 16h20M36 28h12M28 40h20M36 52h12M28 64h20M36 76h12M28 88h20M36 100h12" />
      </svg>
    </span>
  )
}
