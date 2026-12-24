import { ChevronLeft, PanelLeft, X } from 'lucide-react'
import type { ReactNode } from 'react'
import { cn } from '../lib/cn.ts'
import { number } from '../lib/format.ts'
import { useShortcuts, useWide } from '../lib/hooks.ts'
import { createStore, persisted, useStore } from '../lib/store.ts'
import { IconButton } from './button.tsx'
import { Sheet } from './dialog.tsx'

export const drawer = createStore(false)
export const sidebarHidden = persisted('sidebar-hidden', false)

export function Shell({ sidebar, children }: { sidebar: ReactNode; children: ReactNode }) {
  const wide = useWide()
  const hidden = useStore(sidebarHidden)
  const open = useStore(drawer)
  useShortcuts({ '[': () => (wide ? sidebarHidden.set(!hidden) : drawer.set(!open)) })
  return (
    <div className="flex h-full min-h-0 w-full overflow-hidden">
      <a
        href="#inhalt"
        onClick={(event) => {
          event.preventDefault()
          document.getElementById('inhalt')?.focus()
        }}
        className="sr-only z-60 rounded-md bg-fg px-3 py-2 text-sm font-medium text-black focus:not-sr-only focus:fixed focus:top-2 focus:left-2"
      >
        Zum Inhalt springen
      </a>
      {wide ? (
        <aside className={cn('w-60 shrink-0 border-r', hidden && 'hidden')}>{sidebar}</aside>
      ) : (
        <Sheet open={open} onOpenChange={drawer.set} side="left" title="Navigation">
          {sidebar}
        </Sheet>
      )}
      <div id="inhalt" tabIndex={-1} className="flex min-h-0 min-w-0 flex-1 flex-col outline-none">
        {children}
      </div>
    </div>
  )
}

export function NavSection({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-px">
      <h2 className="flex h-7 items-center pl-2 text-xs font-medium text-faint">{title}</h2>
      {children}
    </section>
  )
}

interface NavItemProps {
  href: string
  icon: ReactNode
  active: boolean
  count?: number
  children: string
}

export function NavItem({ href, icon, active, count, children }: NavItemProps) {
  return (
    <a
      href={href}
      onClick={() => drawer.set(false)}
      aria-current={active ? 'page' : undefined}
      className={cn(
        'group flex h-8 w-full items-center gap-2.5 rounded-md px-2 text-left text-sm text-dim transition-colors duration-75 hover:bg-hover hover:text-fg touch:h-10 [&_svg]:size-4 [&_svg]:shrink-0',
        active && 'bg-active text-fg',
      )}
    >
      <span className={cn('flex', active ? 'text-fg' : 'text-faint group-hover:text-dim')}>{icon}</span>
      <span className="min-w-0 flex-1 truncate">{children}</span>
      {Boolean(count) && <span className={cn('text-xs tabular-nums', active ? 'text-fg' : 'text-faint')}>{number(count!)}</span>}
    </a>
  )
}

function MenuButton() {
  const wide = useWide()
  const hidden = useStore(sidebarHidden)
  if (wide && !hidden) return null
  return (
    <IconButton
      label="Seitenleiste einblenden"
      keys="["
      className="-ml-1.5"
      onClick={() => (wide ? sidebarHidden.set(false) : drawer.set(true))}
    >
      <PanelLeft />
    </IconButton>
  )
}

export function TopBar({ menu = true, className, children }: { menu?: boolean; className?: string; children: ReactNode }) {
  return (
    <header className={cn('flex h-13 shrink-0 items-center gap-2 border-b px-3 sm:px-4', className)}>
      {menu && <MenuButton />}
      {children}
    </header>
  )
}

interface PageProps {
  title: ReactNode
  description?: ReactNode
  actions?: ReactNode
  back?: { href: string; label: string }
  narrow?: boolean
  children: ReactNode
}

export function Page({ title, description, actions, back, narrow, children }: PageProps) {
  const wide = useWide()
  const hidden = useStore(sidebarHidden)
  return (
    <main className="scroll-area relative flex min-h-0 min-w-0 flex-1 flex-col">
      {(!wide || hidden) && (
        <div className="flex h-13 shrink-0 items-center border-b px-3 sm:px-4 lg:border-b-0">
          <MenuButton />
        </div>
      )}
      <div
        className={cn('mx-auto w-full px-4 pt-6 pb-16 sm:px-8 sm:pt-10', wide && hidden && 'sm:pt-2', narrow ? 'max-w-3xl' : 'max-w-6xl')}
      >
        {back && (
          <a
            href={back.href}
            className="mb-3 -ml-1 inline-flex items-center gap-1 rounded text-sm text-dim hover:text-fg touch:mb-1 touch:min-h-10"
          >
            <ChevronLeft className="size-4" />
            {back.label}
          </a>
        )}
        <header className="mb-8 flex flex-wrap items-end justify-between gap-x-6 gap-y-4">
          <div className="min-w-0">
            <h1 className="text-2xl font-semibold">{title}</h1>
            {description && <p className="mt-1 max-w-[65ch] text-base text-pretty text-dim">{description}</p>}
          </div>
          {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
        </header>
        {children}
      </div>
    </main>
  )
}

export function SelectionBar({ count, onClear, children }: { count: number; onClear: () => void; children: ReactNode }) {
  const wide = useWide()
  const hidden = useStore(sidebarHidden)
  if (!count) return null
  return (
    <div
      className={cn(
        'pointer-events-none fixed inset-x-0 bottom-0 z-30 flex justify-center px-2 pb-[max(1rem,env(safe-area-inset-bottom))]',
        wide && !hidden && 'left-60',
      )}
    >
      <div
        role="toolbar"
        aria-label="Aktionen für die Auswahl"
        className="pointer-events-auto flex max-w-full animate-appear items-center gap-1 rounded-xl bg-raised p-1.5 shadow-popup"
      >
        <span className="px-2.5 text-sm font-medium whitespace-nowrap tabular-nums">
          {number(count)} <span className="text-dim">ausgewählt</span>
        </span>
        <span className="mx-1 h-5 w-px bg-line-strong" />
        {children}
        <span className="mx-1 h-5 w-px bg-line-strong" />
        <IconButton label="Auswahl aufheben" keys="escape" onClick={onClear}>
          <X />
        </IconButton>
      </div>
    </div>
  )
}
