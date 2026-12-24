import {
  BookOpenText,
  CalendarDays,
  CircleGauge,
  CloudSun,
  Flame,
  Fuel,
  HeartPulse,
  Map as MapIcon,
  PackageX,
  PanelLeftClose,
  PlugZap,
  Radiation,
  Route,
  Search,
  ShieldAlert,
  Siren,
  TrendingUp,
  Waves,
  Wind,
  Zap,
} from 'lucide-react'
import { useEffect, useRef } from 'react'
import type { Status } from '../../shared/types.ts'
import { connection, useData } from '../lib/data.ts'
import { useRoute } from '../lib/route.ts'
import { useStore } from '../lib/store.ts'
import { Badge, Dot } from '../ui/badge.tsx'
import { buttonClass, IconButton } from '../ui/button.tsx'
import { Keys } from '../ui/kbd.tsx'
import { palette } from '../ui/palette.tsx'
import { drawer, NavItem, NavSection, sidebarHidden } from '../ui/shell.tsx'
import { Tip } from '../ui/tooltip.tsx'
import { LogoMark } from './marks.tsx'
import { site } from './site.ts'

const words = { live: 'Live', connecting: 'Verbindet', lost: 'Getrennt' } as const
const hints = {
  live: 'Neue Daten erscheinen von selbst',
  connecting: 'Die Live-Verbindung wird aufgebaut',
  lost: 'Die Seite fragt jede Minute nach, bis die Live-Verbindung wieder steht',
} as const

function Connection({ demo }: { demo: boolean }) {
  const state = useStore(connection)
  if (demo) {
    return (
      <Tip label="Alle Werte sind erfunden">
        <span className="inline-flex">
          <Badge tone="amber">Demo</Badge>
        </span>
      </Tip>
    )
  }
  return (
    <Tip label={hints[state]}>
      <span className="inline-flex h-5 items-center gap-1.5 rounded-full border px-2 text-xs text-dim">
        <Dot tone={state === 'live' ? 'green' : state === 'lost' ? 'red' : 'amber'} className="size-1.5" />
        {words[state]}
      </span>
    </Tip>
  )
}

export function Sidebar() {
  const { path } = useRoute()
  const { data } = useData<Status>('/data/status')
  const list = useRef<HTMLDivElement>(null)
  useEffect(() => {
    list.current?.querySelector('[aria-current]')?.scrollIntoView({ block: 'nearest' })
  }, [path])
  const outages = data?.areas.filter(
    (area) => area.critical && area.id !== 'traffic' && (area.state === 'notice' || area.state === 'problem'),
  ).length
  return (
    <nav aria-label="Hauptnavigation" className="flex h-full min-h-0 flex-col">
      <div className="flex h-13 shrink-0 items-center gap-2 pr-3 pl-3.5">
        <LogoMark className="size-5.5 shrink-0" />
        <a href="/" onClick={() => drawer.set(false)} className="tap min-w-0 flex-1 truncate rounded font-semibold tracking-tight">
          {site.name}
        </a>
        <Connection demo={data?.demo ?? false} />
      </div>
      <div className="flex gap-2 px-2.5 pt-1 pb-3">
        <button
          type="button"
          onClick={() => palette.set(true)}
          className="flex h-8 min-w-0 flex-1 items-center gap-2 rounded-md border border-line-strong bg-bg px-2 text-sm text-faint hover:border-line-hover hover:text-dim touch:h-10"
        >
          <Search className="size-4 shrink-0" />
          <span className="flex-1 truncate text-left">Suchen</span>
          <Keys combo="mod+k" className="touch:hidden" />
        </button>
        <Tip label="Tankstelle suchen" keys="g t">
          <a
            href="/tanken"
            aria-label="Tankstelle suchen"
            onClick={() => drawer.set(false)}
            className={buttonClass({ variant: 'primary', square: true })}
          >
            <Fuel />
          </a>
        </Tip>
      </div>
      <div ref={list} className="scroll-area relative flex min-h-0 flex-1 scroll-pb-4 flex-col gap-5 px-2.5 pb-4">
        <NavSection title="Lage">
          <NavItem href="/" icon={<CircleGauge />} active={path === '/'}>
            Übersicht
          </NavItem>
          <NavItem href="/warnungen" icon={<Siren />} active={path.startsWith('/warnungen')} count={data?.warnings ?? undefined}>
            Warnungen
          </NavItem>
          <NavItem href="/ausfaelle" icon={<PlugZap />} active={path === '/ausfaelle'} count={outages}>
            Ausfälle
          </NavItem>
          <NavItem href="/karte" icon={<MapIcon />} active={path === '/karte'}>
            Karte
          </NavItem>
        </NavSection>
        <NavSection title="Energie und Verkehr">
          <NavItem href="/tanken" icon={<Fuel />} active={path === '/tanken'}>
            Tanken
          </NavItem>
          <NavItem href="/strom" icon={<Zap />} active={path === '/strom'}>
            Strom
          </NavItem>
          <NavItem href="/gas" icon={<Flame />} active={path === '/gas'}>
            Gas
          </NavItem>
          <NavItem href="/verkehr" icon={<Route />} active={path === '/verkehr'}>
            Autobahnen
          </NavItem>
        </NavSection>
        <NavSection title="Umwelt">
          <NavItem href="/wetter" icon={<CloudSun />} active={path === '/wetter'}>
            Wetter
          </NavItem>
          <NavItem href="/luft" icon={<Wind />} active={path === '/luft'}>
            Luft und Pollen
          </NavItem>
          <NavItem href="/pegel" icon={<Waves />} active={path === '/pegel'}>
            Pegel
          </NavItem>
          <NavItem href="/umwelt" icon={<Radiation />} active={path === '/umwelt'}>
            Strahlung und Beben
          </NavItem>
        </NavSection>
        <NavSection title="Alltag">
          <NavItem href="/gesundheit" icon={<HeartPulse />} active={path === '/gesundheit'}>
            Gesundheit
          </NavItem>
          <NavItem href="/rueckrufe" icon={<PackageX />} active={path === '/rueckrufe'}>
            Rückrufe
          </NavItem>
          <NavItem href="/it-sicherheit" icon={<ShieldAlert />} active={path === '/it-sicherheit'}>
            IT-Sicherheit
          </NavItem>
          <NavItem href="/wirtschaft" icon={<TrendingUp />} active={path === '/wirtschaft'}>
            Wirtschaft
          </NavItem>
          <NavItem href="/ferien" icon={<CalendarDays />} active={path === '/ferien'}>
            Ferien und Feiertage
          </NavItem>
          <NavItem href="/quellen" icon={<BookOpenText />} active={path === '/quellen'}>
            Quellen
          </NavItem>
        </NavSection>
      </div>
      <div className="flex min-h-13 items-center gap-3 border-t py-2 pr-2 pl-3.5 text-xs text-faint">
        {data?.demo ? (
          <span>Demo mit erfundenen Daten</span>
        ) : (
          <>
            {data?.operator.imprint && (
              <a href={data.operator.imprint} target="_blank" rel="noreferrer" className="tap rounded hover:text-fg">
                Impressum
              </a>
            )}
            <a href="/datenschutz" onClick={() => drawer.set(false)} className="tap rounded hover:text-fg">
              Datenschutz
            </a>
          </>
        )}
        {site.home && (
          <a
            href={site.home}
            target="_top"
            className="tap rounded text-dim underline decoration-line-hover underline-offset-4 hover:text-fg"
          >
            Website
          </a>
        )}
        <IconButton label="Seitenleiste ausblenden" keys="[" className="ml-auto max-lg:hidden" onClick={() => sidebarHidden.set(true)}>
          <PanelLeftClose />
        </IconButton>
      </div>
    </nav>
  )
}
