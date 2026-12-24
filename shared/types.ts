export type SourceId =
  | 'warnings'
  | 'power'
  | 'outlook'
  | 'frequency'
  | 'gas'
  | 'fuel'
  | 'services'
  | 'platforms'
  | 'health'
  | 'network'
  | 'traffic'
  | 'roadworks'
  | 'weather'
  | 'uv'
  | 'avalanches'
  | 'air'
  | 'pollen'
  | 'water'
  | 'radiation'
  | 'quakes'
  | 'space'
  | 'hospitals'
  | 'infections'
  | 'economy'
  | 'holidays'
  | 'recalls'
  | 'security'
  | 'exploited'

export type State = 'ok' | 'notice' | 'problem' | 'unknown'

export type Severity = 1 | 2 | 3 | 4

export interface SourceInfo {
  id: SourceId
  name: string
  what: string
  url: string
  license: string
  licenseUrl: string | null
  intervalSeconds: number
  configured: boolean
  updatedAt: number | null
  checkedAt: number | null
  error: string | null
  stale: boolean
}

export interface Answer<T> {
  data: T
  updatedAt: number | null
  stale: boolean
  source: { name: string; url: string; license: string; licenseUrl?: string | null }
}

export interface PowerSource {
  key: string
  label: string
  megawatts: number
  renewable: boolean
}

export interface Power {
  measuredAt: number
  loadMegawatts: number
  residualMegawatts: number | null
  weekPeakMegawatts: number
  weekPeakAt: number
  utilization: number
  generationMegawatts: number
  renewableShare: number
  mix: PowerSource[]
  price: { at: number; euroPerMegawattHour: number } | null
  cheapestHour: { at: number; euroPerMegawattHour: number } | null
}

export interface PowerPoint {
  at: number
  loadMegawatts: number | null
  renewableMegawatts: number | null
}

export interface PricePoint {
  at: number
  euroPerMegawattHour: number
}

export interface PowerHistory {
  load: PowerPoint[]
  prices: PricePoint[]
}

export interface PowerOutlook {
  hours: PowerPoint[]
  peak: { at: number; megawatts: number } | null
  zones: { id: string; name: string; measuredAt: number; megawatts: number }[]
  abroad: { country: string; euroPerMegawattHour: number }[]
}

export interface Gas {
  assessedAt: number
  percent: number
  terawattHours: number
  imports: { from: string; to: string; pipeline: number; lng: number | null; utilization: number | null } | null
  stage: 'early' | 'alarm' | 'emergency' | null
  stable: boolean
  history: { at: number; percent: number }[]
}

export interface Frequency {
  measuredAt: number
  hertz: number
  deviationMillihertz: number
}

export type FuelType = 'e5' | 'e10' | 'diesel'

export interface FuelAverage {
  type: FuelType
  mean: number
  median: number
  stations: number
  dayAgo: number | null
}

export interface Fuel {
  measuredAt: number
  averages: FuelAverage[]
  cheapestHour: number | null
}

export interface FuelPoint {
  at: number
  e5: number | null
  e10: number | null
  diesel: number | null
}

export interface Station {
  id: string
  name: string
  brand: string
  street: string
  place: string
  postCode: string
  lat: number
  lng: number
  distance: number
  open: boolean
  prices: Record<FuelType, number | null>
}

export interface StationSearch {
  place: Place
  radius: number
  fetchedAt: number
  stations: Station[]
}

export interface Place {
  code: string
  name: string
  state: string
  lat: number
  lng: number
}

export type Sector = 'power' | 'water' | 'telecom' | 'heat' | 'health' | 'traffic'

export type WarningKind = 'civil' | 'weather' | 'flood' | 'police'

export interface Warning {
  id: string
  title: string
  headline: string
  kind: WarningKind
  severity: Severity
  sector: Sector | null
  allClear: boolean
  startsAt: number
  endsAt: number | null
  sender: string | null
  area: string | null
  description: string | null
  instruction: string | null
  states: string[]
  center: [number, number] | null
}

export interface WarningShape {
  id: string
  severity: Severity
  rings: [number, number][][]
}

export interface Service {
  id: string
  name: string
  group: string
  address: string
  state: State
  latency: number | null
  checkedAt: number | null
  downSince: number | null
  uptime: number | null
  hours: (number | null)[]
}

export interface HealthService {
  id: string
  name: string
  state: State
  detail: string
}

export interface Health {
  measuredAt: number
  services: HealthService[]
}

export interface NetworkAlert {
  signal: string
  startedAt: number
  endedAt: number | null
}

export interface Network {
  state: State
  alerts: NetworkAlert[]
}

export interface Platform {
  id: string
  name: string
  url: string
  state: State
  text: string
}

export interface TrafficItem {
  id: string
  road: string
  kind: 'closure' | 'warning'
  blocked: boolean
  title: string
  direction: string
  details: string[]
  startsAt: number | null
  lat: number
  lng: number
}

export interface Roadwork {
  id: string
  road: string
  title: string
  direction: string
  long: boolean
  endsAt: number | null
  kilometers: number | null
  speed: number | null
  width: number | null
  lat: number
  lng: number
}

export type Sky = 'clear' | 'partly' | 'cloudy' | 'fog' | 'wind' | 'rain' | 'sleet' | 'snow' | 'hail' | 'thunder' | 'unknown'

export interface WeatherNow {
  measuredAt: number
  temperature: number | null
  sky: Sky
  night: boolean
  wind: number | null
  gust: number | null
  rain: number | null
  humidity: number | null
}

export interface CityWeather extends WeatherNow {
  city: string
  state: string
  lat: number
  lng: number
}

export interface WeatherHour {
  at: number
  temperature: number | null
  rain: number | null
  chance: number | null
  wind: number | null
  gust: number | null
  sky: Sky
  night: boolean
}

export interface WeatherDay {
  day: string
  low: number | null
  high: number | null
  rain: number
  chance: number | null
  gust: number | null
  sunHours: number | null
  sky: Sky
}

export interface PlaceWeather {
  place: Place
  station: string | null
  now: WeatherNow | null
  hours: WeatherHour[]
  days: WeatherDay[]
  fetchedAt: number
}

export interface Uv {
  day: string
  cities: { city: string; values: [number, number, number] }[]
}

export interface Avalanches {
  day: string
  regions: { id: string; name: string; level: number; high: number; low: number }[]
}

export type AirLevel = 0 | 1 | 2 | 3 | 4

export type Pollutant = 'pm10' | 'pm25' | 'no2' | 'o3'

export interface AirStation {
  id: string
  name: string
  city: string
  state: string | null
  kind: string
  level: AirLevel
  values: Record<Pollutant, number | null>
  measuredAt: number
  lat: number
  lng: number
}

export interface Air {
  measuredAt: number
  levels: [number, number, number, number, number]
  medians: Record<Pollutant, number | null>
  stations: AirStation[]
}

export type PollenKind = 'hazel' | 'alder' | 'ash' | 'birch' | 'grasses' | 'rye' | 'mugwort' | 'ambrosia'

export interface PollenRegion {
  id: string
  name: string
  states: string[]
  values: Record<PollenKind, [number | null, number | null, number | null]>
}

export interface Pollen {
  day: string
  regions: PollenRegion[]
}

export type WaterState = 'low' | 'normal' | 'high' | 'extreme' | 'unknown'

export interface Gauge {
  id: string
  name: string
  water: string
  value: number
  unit: string
  measuredAt: number
  change: number | null
  state: WaterState
  lat: number
  lng: number
}

export interface Advisory {
  id: string
  title: string
  severity: Severity
  updated: boolean
  publishedAt: number
  url: string
  description: string | null
}

export interface Exploited {
  id: string
  vendor: string
  product: string
  description: string
  ransomware: boolean
  addedAt: number
  url: string
}

export interface RadiationStation {
  id: string
  name: string
  value: number
  measuredAt: number
  lat: number
  lng: number
}

export interface Radiation {
  measuredAt: number
  unit: string
  median: number
  stations: number
  active: number
  raised: RadiationStation[]
  highest: RadiationStation[]
}

export interface Quake {
  id: string
  at: number
  magnitude: number
  depth: number
  place: string
  lat: number
  lng: number
}

export interface SpaceWeather {
  measuredAt: number
  kp: number
  highest: number
  points: { at: number; kp: number }[]
}

export interface Beds {
  occupied: number
  free: number
  total: number
}

export type WardLimit = 'staff' | 'space' | 'devices' | 'material'

export interface Wards {
  regular: number
  tight: number
  limited: number
  silent: number
  reasons: { reason: WardLimit; count: number }[]
}

export interface Hospitals {
  day: string
  total: Beds
  before: number | null
  reserve: number | null
  children: Beds | null
  wards: Wards | null
  states: (Beds & { state: string })[]
  history: { at: number; occupied: number; free: number }[]
}

export interface IllnessWeek {
  week: string
  at: number
  colds: number | null
  flu: number | null
}

export type Virus = 'covid' | 'flu' | 'rsv'

export interface Infections {
  weeks: IllnessWeek[]
  rank: number | null
  sewage: { virus: Virus; points: { at: number; value: number }[] }[]
  doctors: { week: string; total: number; states: { state: string; value: number; before: number | null }[] } | null
  clinics: { week: string; total: number; before: number | null; ages: { label: string; value: number }[] } | null
  influenza: { week: string; cases: number; before: number | null } | null
}

export interface Economy {
  inflation: { at: number; value: number }[]
  unemployment: { at: number; value: number }[]
  bonds: { at: number; value: number }[]
  growth: { quarter: string; value: number }[]
  prices: { month: string; parts: { key: string; label: string; value: number }[] } | null
  currencies: { day: string; list: { code: string; name: string; value: number; before: number | null }[] } | null
}

export interface FreeDay {
  day: string
  name: string
  states: string[]
  nationwide: boolean
}

export interface SchoolBreak {
  from: string
  to: string
  name: string
  state: string
}

export interface Holidays {
  days: FreeDay[]
  breaks: SchoolBreak[]
}

export interface Recall {
  id: string
  title: string
  publishedAt: number
  url: string
  maker: string | null
  reasons: string[]
  batch: string | null
  states: string[]
}

export type AreaId =
  | 'power'
  | 'gas'
  | 'drinking'
  | 'internet'
  | 'telephone'
  | 'health'
  | 'traffic'
  | 'weather'
  | 'flood'
  | 'air'
  | 'pollen'
  | 'radiation'
  | 'space'
  | 'infections'
  | 'recalls'
  | 'security'

export interface Area {
  id: AreaId
  name: string
  state: State
  text: string
  path: string
  critical: boolean
  updatedAt: number | null
}

export interface Incident {
  id: string
  title: string
  text: string
  severity: Severity
  area: AreaId
  path: string
  count: number
  states: string[]
  startsAt: number | null
}

export interface StatusFigures {
  load: { megawatts: number; utilization: number } | null
  e10: number | null
  gas: { percent: number; terawattHours: number } | null
  beds: { free: number; share: number } | null
  reachable: { online: number; total: number } | null
  air: { good: number; stations: number } | null
  inflation: { at: number; value: number } | null
}

export interface Status {
  state: State
  summary: string
  figures: StatusFigures
  areas: Area[]
  incidents: Incident[]
  states: Record<string, number>
  warnings: number | null
  missing: string[]
  demo: boolean
  operator: { imprint: string | null; contact: string | null }
}

export interface MapData {
  missing: SourceId[]
  warnings: WarningShape[]
  quakes: Quake[]
  gauges: Gauge[]
  closures: TrafficItem[]
  cities: CityWeather[]
  air: AirStation[]
}
