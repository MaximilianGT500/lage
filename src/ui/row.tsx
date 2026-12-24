import type { MouseEvent, ReactElement, ReactNode } from 'react'
import { cn } from '../lib/cn.ts'
import { Checkbox } from './controls.tsx'
import { Skeleton } from './state.tsx'
import { Tip } from './tooltip.tsx'

interface ListRowProps {
  id: number | string
  href: string
  label: string
  unread?: boolean
  selected: boolean
  selecting: boolean
  marked?: boolean
  onSelect: (checked: boolean, range: boolean) => void
  wide: ReactNode
  narrow: ReactNode
}

export function ListRow({ id, href, label, unread, selected, selecting, marked, onSelect, wide, narrow }: ListRowProps) {
  return (
    <li
      data-row={id}
      className={cn(
        'group relative flex gap-3 border-b px-3 py-3 transition-colors duration-75 hover:bg-hover sm:px-4 lg:h-11 lg:items-center lg:py-0',
        '[contain-intrinsic-size:auto_44px] [content-visibility:auto]',
        'has-[a:focus-visible]:bg-hover has-[a:focus-visible]:before:absolute has-[a:focus-visible]:before:inset-y-0 has-[a:focus-visible]:before:left-0 has-[a:focus-visible]:before:w-0.5 has-[a:focus-visible]:before:bg-fg',
        marked && 'bg-hover',
        selected && 'bg-active hover:bg-active',
      )}
    >
      <a href={href} aria-label={unread ? `Ungelesen: ${label}` : label} draggable={false} className="absolute inset-0 outline-none" />
      <span className="relative z-10 flex size-5 shrink-0 items-center justify-center lg:size-4">
        <span
          aria-hidden="true"
          className={cn(
            'size-2 rounded-full bg-blue group-focus-within:hidden group-hover:hidden touch:group-hover:block',
            (!unread || selecting || selected) && 'hidden',
            selecting && 'touch:hidden',
          )}
        />
        <span
          className={cn('group-focus-within:block group-hover:block', selecting || selected ? 'block' : 'hidden touch:group-hover:hidden')}
          onClickCapture={(event: MouseEvent) => {
            if (!event.shiftKey) return
            event.preventDefault()
            event.stopPropagation()
            onSelect(!selected, true)
          }}
        >
          <Checkbox checked={selected} onChange={(checked) => onSelect(checked, false)} label={`${label} auswählen`} />
        </span>
      </span>
      <span className="pointer-events-none relative hidden min-w-0 flex-1 items-center gap-3 lg:flex">{wide}</span>
      <span className="pointer-events-none relative flex min-w-0 flex-1 flex-col gap-1 lg:hidden">{narrow}</span>
    </li>
  )
}

export const RowTip = ({ label, className, children }: { label: string; className?: string; children: ReactElement | string }) => (
  <Tip label={label}>
    <span role="img" aria-label={label} className={cn('pointer-events-auto relative z-10 flex items-center justify-center', className)}>
      {children}
    </span>
  </Tip>
)

const widths = ['w-2/3', 'w-1/2', 'w-3/4', 'w-5/12', 'w-3/5']

export const RowSkeletons = ({ rows = 12 }: { rows?: number }) =>
  Array.from({ length: rows }, (_, index) => (
    <li key={index} aria-hidden="true" className="flex h-19 items-center gap-3 border-b px-4 lg:h-11">
      <Skeleton className="size-4 rounded-full" />
      <Skeleton className="size-4 rounded-full" />
      <Skeleton className="hidden h-3 w-32 lg:block" />
      <span className="flex min-w-0 flex-1 flex-col gap-2">
        <Skeleton className={cn('h-3', widths[index % widths.length])} />
        <Skeleton className="h-3 w-1/3 lg:hidden" />
      </span>
      <Skeleton className="size-6 rounded-full" />
      <Skeleton className="hidden h-3 w-10 lg:block" />
    </li>
  ))
