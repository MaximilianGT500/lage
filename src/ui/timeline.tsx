import { Ellipsis } from 'lucide-react'
import type { ReactNode } from 'react'
import { cn } from '../lib/cn.ts'
import { Avatar } from './badge.tsx'
import { Button } from './button.tsx'
import { Time } from './marks.tsx'
import { Menu, type MenuEntry } from './menu.tsx'
import { Skeleton } from './state.tsx'

export const Timeline = ({ children }: { children: ReactNode }) => <ol className="flex flex-col gap-3">{children}</ol>

const tones = {
  incoming: 'bg-raised',
  outgoing: '',
  note: 'border-dashed border-amber/40 bg-note',
  failed: 'border-red/40',
} as const

interface EntryProps {
  tone: keyof typeof tones
  name: string
  badge?: ReactNode
  detail?: ReactNode
  at: number
  menu?: MenuEntry[]
  footer?: ReactNode
  children: ReactNode
}

export function Entry({ tone, name, badge, detail, at, menu, footer, children }: EntryProps) {
  return (
    <li className={cn('group/entry relative rounded-lg border px-4 pt-3 pb-4 sm:px-5', tones[tone])}>
      <header className="flex items-start gap-3">
        <Avatar name={name} size="md" className="mt-0.5" />
        <div className="min-w-0 flex-1">
          <p className="flex min-h-5 items-center gap-2">
            <span className="truncate text-sm font-medium">{name}</span>
            {badge}
          </p>
          {detail && <p className="truncate text-xs text-dim">{detail}</p>}
        </div>
        <div className="relative flex h-7 shrink-0 items-center gap-1">
          <Time
            value={at}
            className={cn('text-xs text-faint', menu && 'group-focus-within/entry:invisible group-hover/entry:invisible touch:visible!')}
          />
          {menu && (
            <span className="flex opacity-0 group-focus-within/entry:opacity-100 group-hover/entry:opacity-100 has-[[data-popup-open]]:opacity-100 not-touch:absolute not-touch:top-0 not-touch:right-0 touch:opacity-100">
              <Menu
                align="end"
                trigger={
                  <Button size="sm" variant="ghost" square aria-label={`Aktionen für den Eintrag von ${name}`}>
                    <Ellipsis />
                  </Button>
                }
                items={menu}
              />
            </span>
          )}
        </div>
      </header>
      <div className="mt-3.5 sm:pl-11">
        {children}
        {footer}
      </div>
    </li>
  )
}

export const EventLine = ({ icon, at, children }: { icon: ReactNode; at: number; children: ReactNode }) => (
  <li className="flex items-start gap-3 px-1 py-1 text-xs text-dim sm:px-4">
    <span className="flex h-4 w-8 shrink-0 items-center justify-center text-faint [&_svg]:size-3.5">{icon}</span>
    <span className="min-w-0 flex-1 text-pretty">{children}</span>
    <Time value={at} className="shrink-0 text-faint" />
  </li>
)

export const TimelineSkeleton = () => (
  <div className="flex flex-col gap-3" aria-hidden="true">
    {[3, 2, 4].map((lines, index) => (
      <div key={index} className="rounded-lg border px-5 py-4">
        <div className="flex items-center gap-3">
          <Skeleton className="size-8 rounded-full" />
          <div className="flex flex-1 flex-col gap-2">
            <Skeleton className="h-3 w-32" />
            <Skeleton className="h-2.5 w-44" />
          </div>
        </div>
        <div className="mt-5 flex flex-col gap-2.5 pl-11">
          {Array.from({ length: lines }, (_, line) => (
            <Skeleton key={line} className={line === lines - 1 ? 'h-3 w-2/5' : 'h-3 w-full'} />
          ))}
        </div>
      </div>
    ))}
  </div>
)
