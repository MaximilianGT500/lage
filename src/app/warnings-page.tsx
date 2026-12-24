import { ArrowLeft, CloudLightning, ListFilter, ShieldAlert, Siren, Waves } from 'lucide-react'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { namesOf, stateNames } from '../../shared/states.ts'
import type { Sector, Warning, WarningKind } from '../../shared/types.ts'
import { useData } from '../lib/data.ts'
import { cn } from '../lib/cn.ts'
import { fullDate, number } from '../lib/format.ts'
import { useNow, useShortcuts, useTitle } from '../lib/hooks.ts'
import { go, href, useRoute } from '../lib/route.ts'
import { Badge, Chip } from '../ui/badge.tsx'
import { Button, ButtonLink } from '../ui/button.tsx'
import { DetailRow, DetailSection } from '../ui/details.tsx'
import { SearchInput } from '../ui/field.tsx'
import { FilterBar, FilterChip } from '../ui/filter.tsx'
import { Time } from '../ui/marks.tsx'
import { Menu } from '../ui/menu.tsx'
import type { PickerItem } from '../ui/picker.tsx'
import { RowSkeletons } from '../ui/row.tsx'
import { TopBar } from '../ui/shell.tsx'
import { Empty, LoadError, Skeleton } from '../ui/state.tsx'
import { GermanyMap, outline, project } from './map.tsx'
import { GaugeOutline, SeverityIcon, severityNames } from './marks.tsx'

export const kinds: Record<WarningKind, { label: string; icon: ReactNode }> = {
  civil: { label: 'Bevölkerungsschutz', icon: <Siren /> },
  weather: { label: 'Wetter', icon: <CloudLightning /> },
  flood: { label: 'Hochwasser', icon: <Waves /> },
  police: { label: 'Polizei', icon: <ShieldAlert /> },
}

export const sectorNames: Record<Sector, string> = {
  power: 'Strom',
  water: 'Trinkwasser',
  telecom: 'Notruf und Telefon',
  heat: 'Gas und Wärme',
  health: 'Gesundheit',
  traffic: 'Verkehr',
}

type FilterKey = 'land' | 'art' | 'stufe' | 'bereich'
const filterKeys: FilterKey[] = ['land', 'art', 'stufe', 'bereich']

const filters: Record<FilterKey, { label: string; items: PickerItem<string>[]; fits: (warning: Warning, values: string[]) => boolean }> = {
  land: {
    label: 'Bundesland',
    items: Object.entries(stateNames).map(([value, label]) => ({ value, label })),
    fits: (warning, values) => warning.states.some((state) => values.includes(state)),
  },
  art: {
    label: 'Art',
    items: Object.entries(kinds).map(([value, { label, icon }]) => ({ value, label, icon })),
    fits: (warning, values) => values.includes(warning.kind),
  },
  stufe: {
    label: 'Stufe',
    items: ([4, 3, 2, 1] as const).map((level) => ({
      value: String(level),
      label: severityNames[level],
      icon: <SeverityIcon severity={level} />,
    })),
    fits: (warning, values) => values.includes(String(warning.severity)),
  },
  bereich: {
    label: 'Versorgung',
    items: Object.entries(sectorNames).map(([value, label]) => ({ value, label })),
    fits: (warning, values) => warning.sector !== null && values.includes(warning.sector),
  },
}

const chosen = (params: Record<string, string>, key: FilterKey) => params[key]?.split(',').filter(Boolean) ?? []

export function regionOf({ states }: Pick<Warning, 'states'>) {
  const names = namesOf(states).join(', ')
  return states.length > 2 || (states.length === 2 && names.length > 26) ? `${states.length} Länder` : names || 'Ohne Angabe'
}

function Start({ value, className }: { value: number; className?: string }) {
  const now = useNow()
  return (
    <span className={cn('whitespace-nowrap', className)}>
      {value > now && 'ab '}
      <Time value={value} />
    </span>
  )
}

function WarningRow({ warning, params }: { warning: Warning; params: Record<string, string> }) {
  const title = warning.allClear ? 'text-dim' : warning.severity >= 3 ? 'font-medium text-white' : 'text-fg'
  const text = warning.area ?? warning.description ?? ''
  return (
    <li
      data-row={warning.id}
      className="group relative flex gap-3 border-b px-3 py-3 transition-colors duration-75 [contain-intrinsic-size:auto_44px] [content-visibility:auto] hover:bg-hover has-[a:focus-visible]:bg-hover has-[a:focus-visible]:before:absolute has-[a:focus-visible]:before:inset-y-0 has-[a:focus-visible]:before:left-0 has-[a:focus-visible]:before:w-0.5 has-[a:focus-visible]:before:bg-fg sm:px-4 lg:h-11 lg:items-center lg:py-0"
    >
      <a
        href={href(`/warnungen/${encodeURIComponent(warning.id)}`, params)}
        aria-label={`${warning.title}, ${regionOf(warning)}, Stufe ${severityNames[warning.severity]}`}
        className="absolute inset-0 outline-none"
      />
      <span className="pointer-events-none hidden min-w-0 flex-1 items-center gap-3 lg:flex">
        <SeverityIcon severity={warning.severity} />
        <span className="w-44 shrink-0 truncate text-sm text-dim">{regionOf(warning)}</span>
        <span className="min-w-0 flex-1 truncate text-sm">
          <span className={title}>{warning.title}</span>
          <span className="ml-2 text-faint">{text}</span>
        </span>
        {warning.allClear && <Badge tone="green">Entwarnung</Badge>}
        {warning.sector && !warning.allClear && <Badge tone="amber">{sectorNames[warning.sector]}</Badge>}
        <Chip tone="gray" className="hidden xl:inline-flex">
          {kinds[warning.kind].label}
        </Chip>
        <Start value={warning.startsAt} className="w-16 shrink-0 text-right text-xs text-faint" />
      </span>
      <span className="pointer-events-none flex min-w-0 flex-1 flex-col gap-1 lg:hidden">
        <span className="flex items-center gap-2">
          <SeverityIcon severity={warning.severity} />
          <span className="min-w-0 flex-1 truncate text-sm text-dim">{regionOf(warning)}</span>
          <Start value={warning.startsAt} className="text-xs text-faint" />
        </span>
        <span className={cn('truncate text-base', title)}>{warning.title}</span>
        <span className="flex items-center gap-2">
          <span className="min-w-0 flex-1 truncate text-sm text-faint">{text}</span>
          {warning.allClear && <Badge tone="green">Entwarnung</Badge>}
        </span>
      </span>
    </li>
  )
}

export function WarningsPage() {
  useTitle('Warnungen')
  const { params } = useRoute()
  const { data, error, reload } = useData<Warning[]>('/data/warnings')
  const [opened, setOpened] = useState<FilterKey | null>(null)
  const [text, setText] = useState(params.q ?? '')
  const list = useRef<HTMLUListElement>(null)
  const field = useRef<HTMLDivElement>(null)
  useEffect(() => setText(params.q ?? ''), [params.q])

  const query = (params.q ?? '').trim().toLocaleLowerCase('de')
  const active = filterKeys.filter((key) => params[key])
  const shown = filterKeys.filter((key) => params[key] || key === opened)
  const rows = (data ?? []).filter(
    (warning) =>
      active.every((key) => filters[key].fits(warning, chosen(params, key))) &&
      (!query ||
        `${warning.title} ${warning.area ?? ''} ${warning.sender ?? ''} ${namesOf(warning.states).join(' ')}`
          .toLocaleLowerCase('de')
          .includes(query)),
  )

  const set = (patch: Record<string, string | undefined>) => go(href('/warnungen', { ...params, ...patch }), true)
  const search = (next: string) => {
    setText(next)
    set({ q: next.trim() || undefined })
  }
  const reset = () => {
    setText('')
    setOpened(null)
    go('/warnungen', true)
  }
  const move = (step: number) => {
    const links = [...(list.current?.querySelectorAll<HTMLAnchorElement>('[data-row] > a') ?? [])]
    const index = links.indexOf(document.activeElement as HTMLAnchorElement)
    const next = links[index < 0 ? (step > 0 ? 0 : links.length - 1) : Math.min(links.length - 1, Math.max(0, index + step))]
    next?.focus({ preventScroll: true })
    next?.parentElement?.scrollIntoView({ block: 'nearest' })
  }
  useShortcuts({
    j: () => move(1),
    k: () => move(-1),
    ArrowDown: () => move(1),
    ArrowUp: () => move(-1),
    '/': () => field.current?.querySelector('input')?.focus(),
  })

  return (
    <main className="flex min-h-0 flex-1 flex-col">
      <TopBar>
        <h1 className="min-w-0 truncate text-base font-semibold tracking-tight">Warnungen</h1>
        {data && <span className="text-sm text-faint tabular-nums">{number(rows.length)}</span>}
        <div className="ml-auto flex items-center gap-2">
          <div ref={field} className="hidden w-60 sm:block">
            <SearchInput
              value={text}
              onChange={search}
              placeholder="Ort oder Stichwort"
              aria-label="Warnungen durchsuchen"
              onKeyDown={(event) => {
                if (event.key === 'Escape') {
                  search('')
                  event.currentTarget.blur()
                }
                if (event.key !== 'Enter' && event.key !== 'ArrowDown') return
                event.preventDefault()
                move(1)
              }}
            />
          </div>
          <Menu
            align="end"
            trigger={
              <Button icon={<ListFilter />} aria-label="Filter">
                <span className="max-sm:sr-only">Filter</span>
                {active.length > 0 && <span className="text-dim tabular-nums">{active.length}</span>}
              </Button>
            }
            items={filterKeys.map((key) => ({
              label: filters[key].label,
              checked: Boolean(params[key]),
              onSelect: () => setTimeout(() => setOpened(key), 0),
            }))}
          />
        </div>
      </TopBar>
      {(shown.length > 0 || query) && (
        <FilterBar onReset={reset}>
          {query && (
            <Chip tone="gray" onRemove={() => search('')}>
              {params.q!}
            </Chip>
          )}
          {shown.map((key) => (
            <FilterChip
              key={key}
              label={filters[key].label}
              items={filters[key].items}
              value={chosen(params, key)}
              open={opened === key}
              onOpenChange={(open) => setOpened(open ? key : null)}
              onChange={(value) => set({ [key]: value.join(',') || undefined })}
              onRemove={() => {
                setOpened(null)
                set({ [key]: undefined })
              }}
            />
          ))}
        </FilterBar>
      )}
      <div className="scroll-area relative min-h-0 flex-1">
        {!data && error ? (
          <LoadError className="min-h-full" body={error.message} retry={reload} />
        ) : !data ? (
          <ul aria-busy="true" aria-label="Wird geladen">
            <RowSkeletons rows={14} />
          </ul>
        ) : rows.length ? (
          <>
            <ul ref={list} aria-label="Warnungen">
              {rows.map((warning) => (
                <WarningRow key={warning.id} warning={warning} params={params} />
              ))}
            </ul>
            <p className="px-3 py-6 text-xs text-pretty text-faint sm:px-4">
              Alle Warnungen stammen von warnung.bund.de. Diese Seite ist kein amtlicher Warndienst, im Notfall hilft die 112.
            </p>
          </>
        ) : active.length || query ? (
          <Empty
            className="min-h-full"
            icon={<GaugeOutline />}
            title="Keine Treffer"
            body={query ? `Zu „${params.q}“ gibt es gerade keine Warnung.` : 'Zu diesen Filtern gibt es gerade keine Warnung.'}
            action={<Button onClick={reset}>Filter zurücksetzen</Button>}
          />
        ) : (
          <Empty
            className="min-h-full"
            icon={<GaugeOutline />}
            title="Keine Warnungen"
            body="In ganz Deutschland liegt gerade nichts vor. Neue Warnungen erscheinen hier von selbst."
          />
        )}
      </div>
    </main>
  )
}

type FullWarning = Warning & { rings: [number, number][][] }

function AreaMap({ warning }: { warning: FullWarning }) {
  if (!warning.rings.length) return null
  const points = warning.rings.flat().map(([lng, lat]) => project(lng, lat))
  const xs = points.map(([x]) => x)
  const ys = points.map(([, y]) => y)
  const size = Math.max(150, (Math.max(...xs) - Math.min(...xs)) * 1.8, (Math.max(...ys) - Math.min(...ys)) * 1.8)
  const x = (Math.min(...xs) + Math.max(...xs)) / 2
  const y = (Math.min(...ys) + Math.max(...ys)) / 2
  return (
    <GermanyMap
      label={`Karte des Warngebiets: ${warning.area ?? regionOf(warning)}`}
      viewBox={`${x - size / 2} ${y - size / 2} ${size} ${size}`}
      className="rounded-lg border"
    >
      <path
        d={outline(warning.rings)}
        strokeWidth="1.500"
        vectorEffect="non-scaling-stroke"
        className={cn('pointer-events-none', warning.severity >= 3 ? 'fill-red/35 stroke-red' : 'fill-amber/25 stroke-amber')}
      />
    </GermanyMap>
  )
}

const Details = ({ warning }: { warning: FullWarning }) => (
  <>
    <DetailSection title="Einordnung">
      <dl>
        <DetailRow label="Stufe">
          <span className="flex items-center gap-2">
            <SeverityIcon severity={warning.severity} />
            {severityNames[warning.severity]}
          </span>
        </DetailRow>
        <DetailRow label="Art">{kinds[warning.kind].label}</DetailRow>
        {warning.sector && <DetailRow label="Versorgung">{sectorNames[warning.sector]}</DetailRow>}
      </dl>
    </DetailSection>
    <DetailSection title="Zeitraum">
      <dl>
        <DetailRow label="Von">{fullDate(warning.startsAt)}</DetailRow>
        <DetailRow label="Bis">{warning.endsAt ? fullDate(warning.endsAt) : 'Offen'}</DetailRow>
      </dl>
    </DetailSection>
    <DetailSection title="Gebiet">
      <AreaMap warning={warning} />
      <p className="mt-3 text-sm text-pretty">{namesOf(warning.states).join(', ') || 'Ohne Angabe'}</p>
      {warning.area && <p className="mt-1 text-xs text-pretty text-dim">{warning.area}</p>}
    </DetailSection>
  </>
)

export function WarningPage({ id }: { id: string }) {
  const { params } = useRoute()
  const { data: warning, error, reload } = useData<FullWarning>(`/data/warnings/${encodeURIComponent(id)}`)
  useTitle(warning?.title ?? 'Warnung')
  const back = href('/warnungen', params)
  useShortcuts({ Escape: () => go(back) })
  if (error && !warning) {
    return (
      <main className="flex min-h-0 flex-1 flex-col">
        <TopBar>
          <ButtonLink square variant="ghost" href={back} aria-label="Zurück zu den Warnungen" className="-ml-1.5">
            <ArrowLeft />
          </ButtonLink>
        </TopBar>
        {error.code === 'not_found' ? (
          <Empty
            heading="h1"
            className="flex-1"
            icon={<GaugeOutline />}
            title="Diese Warnung gilt nicht mehr"
            body={error.message}
            action={<ButtonLink href="/warnungen">Zu den Warnungen</ButtonLink>}
          />
        ) : (
          <>
            <h1 className="sr-only">Warnung</h1>
            <LoadError className="flex-1" body={error.message} retry={reload} />
          </>
        )}
      </main>
    )
  }
  return (
    <main className="flex min-h-0 flex-1 flex-col">
      <TopBar menu={false}>
        <ButtonLink square variant="ghost" href={back} aria-label="Zurück zu den Warnungen" className="-ml-1.5">
          <ArrowLeft />
        </ButtonLink>
        {warning ? (
          <h1 className="min-w-0 truncate text-base font-semibold tracking-tight">{warning.title}</h1>
        ) : (
          <h1 className="text-base">
            <span className="sr-only">Warnung wird geladen</span>
            <Skeleton className="h-4 w-64" />
          </h1>
        )}
      </TopBar>
      <div className="scroll-area relative flex min-h-0 flex-1 flex-col xl:flex-row xl:overflow-hidden">
        <div className="scroll-area relative min-w-0 max-xl:shrink-0 max-xl:overflow-visible xl:flex-1">
          <div className="mx-auto flex max-w-3xl flex-col gap-3 p-4">
            {warning ? (
              <>
                {warning.allClear && (
                  <p className="flex items-center gap-2 px-1 text-sm text-green">
                    <Badge tone="green">Entwarnung</Badge> Die Gefahr ist vorbei.
                  </p>
                )}
                <section className="rounded-lg border bg-raised p-4">
                  <h2 className="mb-2 text-sm font-medium">Was los ist</h2>
                  <p className="prose max-w-[65ch] whitespace-pre-line">{warning.description ?? warning.headline}</p>
                </section>
                {warning.instruction && (
                  <section className="rounded-lg border bg-raised p-4">
                    <h2 className="mb-2 text-sm font-medium">Was du tun kannst</h2>
                    <p className="prose max-w-[65ch] whitespace-pre-line">{warning.instruction}</p>
                  </section>
                )}
                <p className="px-1 text-xs text-faint">
                  {warning.sender ? `Herausgegeben von ${warning.sender}, ` : ''}verbreitet über warnung.bund.de.
                </p>
              </>
            ) : (
              [0, 1].map((index) => (
                <div key={index} className="flex h-32 flex-col gap-3 rounded-lg border bg-raised p-4">
                  <Skeleton className="h-3 w-24" />
                  <Skeleton className="h-3 w-5/6" />
                  <Skeleton className="h-3 w-2/3" />
                </div>
              ))
            )}
          </div>
        </div>
        {warning && (
          <aside
            aria-label="Details"
            className="scroll-area relative shrink-0 border-t max-xl:overflow-visible xl:w-80 xl:border-t-0 xl:border-l"
          >
            <Details warning={warning} />
          </aside>
        )}
      </div>
    </main>
  )
}
