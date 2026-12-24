import {
  BookOpenText,
  CalendarDays,
  CircleGauge,
  CloudSun,
  Flame,
  Fuel,
  HeartPulse,
  Keyboard,
  Map as MapIcon,
  PackageX,
  PlugZap,
  Radiation,
  Route,
  ShieldAlert,
  Siren,
  TrendingUp,
  Waves,
  Wind,
  Zap,
} from 'lucide-react'
import { useEffect, type ReactNode } from 'react'
import { stateNames } from '../../shared/states.ts'
import { connect } from '../lib/data.ts'
import { useShortcuts } from '../lib/hooks.ts'
import { followLinks, go, href, useRoute } from '../lib/route.ts'
import { ButtonLink } from '../ui/button.tsx'
import { Palette, type Command } from '../ui/palette.tsx'
import { Shell } from '../ui/shell.tsx'
import { help, ShortcutsDialog, type ShortcutGroup } from '../ui/shortcuts.tsx'
import { Empty } from '../ui/state.tsx'
import { Toaster } from '../ui/toaster.tsx'
import { TipProvider } from '../ui/tooltip.tsx'
import { AirPage } from './air-page.tsx'
import { HolidaysPage, RecallsPage } from './daily-pages.tsx'
import { NaturePage, SecurityPage, TrafficPage, WaterPage } from './data-pages.tsx'
import { EconomyPage } from './economy-page.tsx'
import { FuelPage } from './fuel-page.tsx'
import { GasPage } from './gas-page.tsx'
import { HealthPage } from './health-page.tsx'
import { PrivacyPage, SourcesPage } from './info-pages.tsx'
import { MapPage } from './map-page.tsx'
import { GaugeOutline } from './marks.tsx'
import { OutagesPage } from './outages-page.tsx'
import { OverviewPage } from './overview-page.tsx'
import { PowerPage } from './power-page.tsx'
import { Sidebar } from './sidebar.tsx'
import { WarningPage, WarningsPage } from './warnings-page.tsx'
import { WeatherPage } from './weather-page.tsx'

const pages: { path: string; label: string; keys: string; icon: ReactNode; words?: string; page: () => ReactNode }[] = [
  { path: '/', label: 'Übersicht', keys: 'g u', icon: <CircleGauge />, page: () => <OverviewPage /> },
  {
    path: '/warnungen',
    label: 'Warnungen',
    keys: 'g w',
    icon: <Siren />,
    words: 'NINA Unwetter Katastrophenschutz',
    page: () => <WarningsPage />,
  },
  {
    path: '/ausfaelle',
    label: 'Ausfälle',
    keys: 'g f',
    icon: <PlugZap />,
    words: 'Störung Stromausfall Internet Notruf KRITIS Discord Cloudflare',
    page: () => <OutagesPage />,
  },
  { path: '/karte', label: 'Karte', keys: 'g k', icon: <MapIcon />, page: () => <MapPage /> },
  {
    path: '/tanken',
    label: 'Tanken',
    keys: 'g t',
    icon: <Fuel />,
    words: 'Benzin Diesel Super E10 Spritpreise Tankstelle',
    page: () => <FuelPage />,
  },
  {
    path: '/strom',
    label: 'Strom',
    keys: 'g s',
    icon: <Zap />,
    words: 'Netzlast Energie Auslastung Börsenpreis Prognose',
    page: () => <PowerPage />,
  },
  { path: '/gas', label: 'Gas', keys: 'g g', icon: <Flame />, words: 'Gasspeicher Füllstand LNG Heizung', page: () => <GasPage /> },
  {
    path: '/verkehr',
    label: 'Autobahnen',
    keys: 'g v',
    icon: <Route />,
    words: 'Stau Sperrung Verkehr Baustelle',
    page: () => <TrafficPage />,
  },
  {
    path: '/wetter',
    label: 'Wetter',
    keys: 'g c',
    icon: <CloudSun />,
    words: 'Vorhersage Temperatur Regen Wind UV Lawinen Schnee',
    page: () => <WeatherPage />,
  },
  {
    path: '/luft',
    label: 'Luft und Pollen',
    keys: 'g l',
    icon: <Wind />,
    words: 'Feinstaub Stickstoffdioxid Ozon Heuschnupfen Allergie',
    page: () => <AirPage />,
  },
  { path: '/pegel', label: 'Pegel', keys: 'g p', icon: <Waves />, words: 'Hochwasser Wasserstand Fluss', page: () => <WaterPage /> },
  {
    path: '/umwelt',
    label: 'Strahlung und Beben',
    keys: 'g b',
    icon: <Radiation />,
    words: 'Erdbeben Radioaktivität Sonnensturm Polarlicht',
    page: () => <NaturePage />,
  },
  {
    path: '/gesundheit',
    label: 'Gesundheit',
    keys: 'g d',
    icon: <HeartPulse />,
    words: 'Corona Grippe RSV Intensivbetten Krankenhaus RKI Abwasser',
    page: () => <HealthPage />,
  },
  {
    path: '/rueckrufe',
    label: 'Rückrufe',
    keys: 'g r',
    icon: <PackageX />,
    words: 'Lebensmittelwarnung Produkt Allergene',
    page: () => <RecallsPage />,
  },
  {
    path: '/it-sicherheit',
    label: 'IT-Sicherheit',
    keys: 'g i',
    icon: <ShieldAlert />,
    words: 'BSI CERT CISA Sicherheitslücke CVE',
    page: () => <SecurityPage />,
  },
  {
    path: '/wirtschaft',
    label: 'Wirtschaft',
    keys: 'g a',
    icon: <TrendingUp />,
    words: 'Inflation Preise Arbeitslosigkeit Zinsen Euro Dollar Kurs',
    page: () => <EconomyPage />,
  },
  {
    path: '/ferien',
    label: 'Ferien und Feiertage',
    keys: 'g e',
    icon: <CalendarDays />,
    words: 'Schulferien Urlaub Brückentag',
    page: () => <HolidaysPage />,
  },
  { path: '/quellen', label: 'Quellen', keys: 'g q', icon: <BookOpenText />, words: 'Lizenz Daten', page: () => <SourcesPage /> },
]

const shortcuts: ShortcutGroup[] = [
  {
    title: 'Überall',
    entries: [
      ['mod+k', 'Suche und Befehle'],
      ['[', 'Seitenleiste ein- und ausblenden'],
      ['?', 'Diese Übersicht'],
    ],
  },
  {
    title: 'Warnungen',
    entries: [
      ['j', 'Nächste Warnung'],
      ['k', 'Vorherige Warnung'],
      ['enter', 'Warnung öffnen'],
      ['/', 'Suchen'],
      ['escape', 'Zurück zur Liste'],
    ],
  },
  { title: 'Gehe zu', entries: pages.map((page) => [page.keys, page.label]) },
]

const NotFound = () => (
  <main className="flex flex-1 flex-col">
    <Empty
      heading="h1"
      className="flex-1"
      icon={<GaugeOutline />}
      title="Diese Seite gibt es nicht"
      body="Vielleicht hat sich die Adresse geändert."
      action={<ButtonLink href="/">Zur Übersicht</ButtonLink>}
    />
  </main>
)

const decoded = (value: string) => {
  try {
    return decodeURIComponent(value)
  } catch {
    return value
  }
}

function View({ path }: { path: string }) {
  const warning = /^\/warnungen\/(.+)$/.exec(path)
  if (warning) return <WarningPage key={warning[1]} id={decoded(warning[1]!)} />
  if (path === '/datenschutz') return <PrivacyPage />
  return pages.find((page) => page.path === path)?.page() ?? <NotFound />
}

export function App() {
  const { path } = useRoute()
  useEffect(connect, [])
  useEffect(() => {
    document.addEventListener('click', followLinks)
    return () => document.removeEventListener('click', followLinks)
  }, [])
  useShortcuts(Object.fromEntries(pages.map((page) => [page.keys, () => go(page.path)])))
  const commands: { title: string; commands: Command[] }[] = [
    {
      title: 'Gehe zu',
      commands: pages.map((page) => ({
        label: page.label,
        icon: page.icon,
        keys: page.keys,
        keywords: page.words,
        run: () => go(page.path),
      })),
    },
    {
      title: 'Warnungen in',
      commands: Object.entries(stateNames).map(([code, name]) => ({
        label: name,
        icon: <Siren />,
        keywords: code,
        run: () => go(href('/warnungen', { land: code })),
      })),
    },
    { title: 'Hilfe', commands: [{ label: 'Tastenkürzel', icon: <Keyboard />, keys: '?', run: () => help.set(true) }] },
  ]
  return (
    <TipProvider>
      <Shell sidebar={<Sidebar />}>
        <View path={path} />
      </Shell>
      <Palette groups={commands} placeholder="Seite oder Bundesland" />
      <ShortcutsDialog groups={shortcuts} />
      <Toaster />
    </TipProvider>
  )
}
