import { cn } from '../lib/cn.ts'
import { compactSpan, fullDate, relative, shortTime } from '../lib/format.ts'
import { useNow } from '../lib/hooks.ts'
import { Tip } from './tooltip.tsx'

const shapes = {
  new: 'text-blue',
  active: 'text-amber',
  waiting: 'text-purple',
  paused: 'text-dim',
  done: 'text-green',
  closed: 'text-faint',
} as const

export type Shape = keyof typeof shapes

interface MarkProps {
  label?: string
  className?: string
}

export function StatusMark({ shape, label, className }: MarkProps & { shape: Shape }) {
  return (
    <svg
      viewBox="0 0 16 16"
      fill="none"
      className={cn('size-4 shrink-0', shapes[shape], className)}
      role={label ? 'img' : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
    >
      {shape === 'done' ? (
        <>
          <circle cx="8" cy="8" r="7" fill="currentColor" />
          <path
            d="m5 8.200 2.100 2.100L11.200 6"
            stroke="var(--color-black)"
            strokeWidth="1.700"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </>
      ) : (
        <circle
          cx="8"
          cy="8"
          r="6.200"
          stroke="currentColor"
          strokeWidth="1.600"
          strokeDasharray={shape === 'new' ? '2.200 1.695' : undefined}
        />
      )}
      {shape === 'new' && <circle cx="8" cy="8" r="2" fill="currentColor" />}
      {shape === 'active' && <path d="M8 4.200a3.800 3.800 0 0 1 0 7.600Z" fill="currentColor" />}
      {shape === 'waiting' && (
        <path d="M8 4.800V8l2.200 1.400" stroke="currentColor" strokeWidth="1.600" strokeLinecap="round" strokeLinejoin="round" />
      )}
      {shape === 'paused' && (
        <path d="M6.500 5.900v4.200M9.500 5.900v4.200" stroke="currentColor" strokeWidth="1.600" strokeLinecap="round" />
      )}
      {shape === 'closed' && <path d="M5.400 8h5.200" stroke="currentColor" strokeWidth="1.600" strokeLinecap="round" />}
    </svg>
  )
}

const levels = { 1: 'text-faint', 2: 'text-dim', 3: 'text-fg', alarm: 'text-red' } as const

export type Level = keyof typeof levels

export function LevelMark({ level, label, className }: MarkProps & { level: Level }) {
  return (
    <svg
      viewBox="0 0 16 16"
      fill="currentColor"
      className={cn('size-4 shrink-0', levels[level], className)}
      role={label ? 'img' : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
    >
      {level === 'alarm' ? (
        <path
          fillRule="evenodd"
          d="M4 1h8a3 3 0 0 1 3 3v8a3 3 0 0 1-3 3H4a3 3 0 0 1-3-3V4a3 3 0 0 1 3-3Zm3.100 3 .25 5h1.300l.25-5H7.100ZM8 10.600a.95.95 0 1 0 0 1.900.95.95 0 0 0 0-1.900Z"
        />
      ) : (
        [0, 1, 2].map((index) => (
          <rect
            key={index}
            x={2 + index * 4.5}
            y={9.5 - index * 3.5}
            width="3"
            height={4.5 + index * 3.5}
            rx="1"
            fillOpacity={index < level ? 1 : 0.25}
          />
        ))
      )}
    </svg>
  )
}

const HOUR = 3_600_000

export function DeadlineChip({ due, what, className }: { due: number | null; what: string; className?: string }) {
  const now = useNow()
  if (due === null) return null
  const left = due - now
  const late = left < 0
  return (
    <Tip label={`${what} ${late ? 'war fällig am' : 'fällig am'} ${fullDate(due)}`}>
      <span
        className={cn(
          'inline-flex h-5.5 items-center gap-1 rounded-full text-xs whitespace-nowrap tabular-nums',
          late ? 'bg-red-soft px-2 text-red' : left < HOUR ? 'bg-amber-soft px-2 text-amber' : 'px-1 text-faint',
          className,
        )}
      >
        <svg
          viewBox="0 0 12 12"
          className="size-3"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.300"
          strokeLinecap="round"
          aria-hidden="true"
        >
          <circle cx="6" cy="6" r="4.700" />
          <path d="M6 3.600V6l1.600 1" />
        </svg>
        {late ? `${compactSpan(left)} zu spät` : compactSpan(left)}
      </span>
    </Tip>
  )
}

export function Time({ value, mode = 'short', className }: { value: number; mode?: 'short' | 'relative'; className?: string }) {
  const now = useNow()
  return (
    <time dateTime={new Date(value).toISOString()} title={fullDate(value)} className={cn('whitespace-nowrap tabular-nums', className)}>
      {mode === 'short' ? shortTime(value, now) : relative(value, now)}
    </time>
  )
}
