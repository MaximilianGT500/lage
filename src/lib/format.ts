const LOCALE = 'de-DE'
const MINUTE = 60_000
const HOUR = 60 * MINUTE
const DAY = 24 * HOUR

const time = new Intl.DateTimeFormat(LOCALE, { hour: '2-digit', minute: '2-digit' })
const weekday = new Intl.DateTimeFormat(LOCALE, { weekday: 'short' })
const dayMonth = new Intl.DateTimeFormat(LOCALE, { day: 'numeric', month: 'short' })
const dayMonthYear = new Intl.DateTimeFormat(LOCALE, { day: '2-digit', month: '2-digit', year: '2-digit' })
const longDate = new Intl.DateTimeFormat(LOCALE, { day: 'numeric', month: 'long', year: 'numeric' })
const full = new Intl.DateTimeFormat(LOCALE, { dateStyle: 'long', timeStyle: 'short' })
const whole = new Intl.NumberFormat(LOCALE)
const decimal = new Intl.NumberFormat(LOCALE, { maximumFractionDigits: 1 })
const share = new Intl.NumberFormat(LOCALE, { style: 'percent', maximumFractionDigits: 0 })
const compare = new Intl.Collator(LOCALE, { sensitivity: 'base', numeric: true })

const startOfDay = (value: number) => new Date(value).setHours(0, 0, 0, 0)

export const byName = (left: { name: string }, right: { name: string }) => compare.compare(left.name, right.name)
export const number = (value: number) => whole.format(value)
export const percent = (value: number) => share.format(value)
export const clockTime = (value: number) => time.format(value)
export const date = (value: number) => longDate.format(value)
export const fullDate = (value: number) => `${full.format(value)} Uhr`

export function shortTime(value: number, now = Date.now()) {
  const days = Math.round((startOfDay(now) - startOfDay(value)) / DAY)
  if (days === 0) return time.format(value)
  if (days === 1) return 'Gestern'
  if (days > 1 && days < 7) return weekday.format(value).replace(/\.$/, '')
  if (new Date(value).getFullYear() === new Date(now).getFullYear()) return dayMonth.format(value)
  return dayMonthYear.format(value)
}

export const dayOnly = (value: number, now = Date.now()) => (startOfDay(value) === startOfDay(now) ? 'Heute' : shortTime(value, now))

export function dayLabel(value: number, now = Date.now()) {
  const days = Math.round((startOfDay(now) - startOfDay(value)) / DAY)
  if (days === 0) return 'Heute'
  if (days === 1) return 'Gestern'
  if (days === -1) return 'Morgen'
  return longDate.format(value)
}

export function relative(value: number, now = Date.now()) {
  const gap = now - value
  if (gap < -MINUTE) return `in ${span(-gap)}`
  if (gap < 45_000) return 'gerade eben'
  if (gap < DAY * 7) return `vor ${span(gap)}`
  return `am ${shortTime(value, now)}`
}

function span(gap: number) {
  if (gap < HOUR) return `${Math.max(1, Math.round(gap / MINUTE))} Min.`
  if (gap < DAY) return `${Math.round(gap / HOUR)} Std.`
  const days = Math.round(gap / DAY)
  return days === 1 ? '1 Tag' : `${days} Tagen`
}

export function compactSpan(gap: number) {
  const size = Math.abs(gap)
  if (size < HOUR) return `${Math.max(1, Math.round(size / MINUTE))} Min.`
  if (size < 2 * DAY) return `${Math.round(size / HOUR)} Std.`
  return `${Math.round(size / DAY)} Tage`
}

export function duration(exact: number) {
  const minutes = Math.round(exact)
  if (minutes < 1) return 'unter 1 Min.'
  if (minutes < 60) return `${minutes} Min.`
  if (minutes < 60 * 23.95) return `${decimal.format(minutes / 60)} Std.`
  const days = decimal.format(minutes / (60 * 24))
  return `${days} ${days === '1' ? 'Tag' : 'Tage'}`
}

export function bytes(size: number) {
  if (size < 1024) return `${size} B`
  if (size < 1024 * 1024) return `${Math.round(size / 1024)} KB`
  return `${decimal.format(size / 1024 / 1024)} MB`
}

export const count = (value: number, one: string, many: string) => `${number(value)} ${value === 1 ? one : many}`

export const initials = (name: string) => {
  const words = name.trim().split(/\s+/).filter(Boolean)
  const first = words[0]?.[0] ?? '?'
  const last = words.length > 1 ? (words.at(-1)?.[0] ?? '') : ''
  return (first + last).toUpperCase()
}

const exact = new Intl.NumberFormat(LOCALE, { minimumFractionDigits: 1, maximumFractionDigits: 1 })
const cents = new Intl.NumberFormat(LOCALE, { minimumFractionDigits: 3, maximumFractionDigits: 3 })
const dayHour = new Intl.DateTimeFormat(LOCALE, { weekday: 'short', hour: '2-digit', minute: '2-digit' })

export const gigawatts = (megawatts: number) => `${exact.format(megawatts / 1000)} GW`
export const fuelPrice = (value: number) => `${cents.format(value)} €`
export const oneDecimal = (value: number) => exact.format(value)
export const centsPerKilowattHour = (euroPerMegawattHour: number) => `${exact.format(euroPerMegawattHour / 10)} ct`
export const hourLabel = (value: number) => `${dayHour.format(value)} Uhr`
export const hourOf = (value: number) => `${new Date(value).getHours()} Uhr`

const rounded = new Intl.NumberFormat(LOCALE, { maximumFractionDigits: 0 })
const change = new Intl.NumberFormat(LOCALE, { maximumFractionDigits: 1, signDisplay: 'exceptZero' })
const exactChange = new Intl.NumberFormat(LOCALE, { minimumFractionDigits: 1, maximumFractionDigits: 1, signDisplay: 'exceptZero' })
const monthYear = new Intl.DateTimeFormat(LOCALE, { month: 'long', year: 'numeric', timeZone: 'UTC' })
const weekdayDate = new Intl.DateTimeFormat(LOCALE, { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' })
const weekdayDateYear = new Intl.DateTimeFormat(LOCALE, {
  weekday: 'short',
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  timeZone: 'UTC',
})
const longDay = new Intl.DateTimeFormat(LOCALE, { weekday: 'long', timeZone: 'UTC' })
const berlinDay = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Berlin', year: 'numeric', month: '2-digit', day: '2-digit' })

export const degrees = (value: number) => `${rounded.format(value).replace(/^-0$/, '0')} °C`
export const rate = (value: number) => `${exact.format(value)} %`
export const signedRate = (value: number) => `${exactChange.format(value)} %`
export const signed = (value: number) => change.format(value)
export const millimeters = (value: number) => `${exact.format(value)} mm`
export const speed = (value: number) => `${rounded.format(value)} km/h`
export const month = (value: number) => monthYear.format(value)

export const today = (now = Date.now()) => berlinDay.format(now)
const noon = (day: string) => Date.parse(`${day}T12:00:00Z`)
export const daysUntil = (day: string, now = Date.now()) => Math.round((noon(day) - noon(today(now))) / DAY)

export function dayText(day: string, now = Date.now()) {
  const left = daysUntil(day, now)
  if (left === 0) return 'Heute'
  if (left === 1) return 'Morgen'
  if (left === -1) return 'Gestern'
  if (left > 1 && left < 7) return longDay.format(noon(day))
  return dateText(day, now)
}

export const shortDay = (day: string) => weekdayDate.format(noon(day))
export const dateText = (day: string, now = Date.now()) =>
  (day.slice(0, 4) === today(now).slice(0, 4) ? weekdayDate : weekdayDateYear).format(noon(day))

export function weekText(week: string) {
  const [year = '', number = ''] = week.split('-W')
  return `Kalenderwoche ${Number(number)}, ${year}`
}
