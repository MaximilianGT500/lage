import { X } from 'lucide-react'
import type { ReactNode } from 'react'
import { cn } from '../lib/cn.ts'
import { initials } from '../lib/format.ts'

const tones = {
  gray: 'bg-active text-dim',
  blue: 'bg-blue-soft text-blue',
  purple: 'bg-purple-soft text-purple',
  pink: 'bg-pink-soft text-pink',
  red: 'bg-red-soft text-red',
  amber: 'bg-amber-soft text-amber',
  green: 'bg-green-soft text-green',
  teal: 'bg-teal-soft text-teal',
} as const

const dots = {
  gray: 'bg-dim',
  blue: 'bg-blue',
  purple: 'bg-purple',
  pink: 'bg-pink',
  red: 'bg-red',
  amber: 'bg-amber',
  green: 'bg-green',
  teal: 'bg-teal',
} as const

export type Tone = keyof typeof tones

export function Badge({
  tone = 'gray',
  icon,
  className,
  children,
}: {
  tone?: Tone
  icon?: ReactNode
  className?: string
  children: ReactNode
}) {
  return (
    <span
      className={cn(
        'inline-flex h-5 max-w-full items-center gap-1 rounded-full px-2 text-xs font-medium whitespace-nowrap [&_svg]:size-3',
        tones[tone],
        className,
      )}
    >
      {icon}
      <span className="truncate">{children}</span>
    </span>
  )
}

export const Dot = ({ tone, className }: { tone: Tone; className?: string }) => (
  <span aria-hidden="true" className={cn('size-2 shrink-0 rounded-full', dots[tone], className)} />
)

export function Chip({ tone, onRemove, className, children }: { tone: Tone; onRemove?: () => void; className?: string; children: string }) {
  return (
    <span
      className={cn(
        'inline-flex h-5.5 max-w-44 items-center gap-1.5 rounded-full border px-2 text-xs whitespace-nowrap text-dim',
        className,
      )}
    >
      <Dot tone={tone} />
      <span className="truncate">{children}</span>
      {onRemove && (
        <button
          type="button"
          onClick={onRemove}
          aria-label={`${children} entfernen`}
          className="tap -mr-1 rounded-full p-0.5 hover:bg-active hover:text-fg"
        >
          <X className="size-3" />
        </button>
      )}
    </span>
  )
}

const sizes = {
  xs: 'size-5 text-3xs',
  sm: 'size-6 text-2xs',
  md: 'size-8 text-xs',
  lg: 'size-12 text-lg',
} as const

interface AvatarProps {
  name: string
  size?: keyof typeof sizes
  status?: 'online' | 'away'
  className?: string
}

export function Avatar({ name, size = 'sm', status, className }: AvatarProps) {
  return (
    <span className={cn('relative inline-flex shrink-0', className)}>
      <span
        aria-hidden="true"
        className={cn(
          'inline-flex items-center justify-center rounded-full bg-line font-medium text-dim ring-1 ring-line-strong ring-inset',
          sizes[size],
        )}
      >
        {initials(name)}
      </span>
      {status && (
        <span
          className={cn(
            'absolute -right-0.5 -bottom-0.5 size-2.5 rounded-full border-2 border-bg',
            status === 'online' ? 'bg-green' : 'bg-amber',
          )}
        />
      )}
    </span>
  )
}
