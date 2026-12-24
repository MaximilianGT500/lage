export const MINUTE = 60_000
export const HOUR = 60 * MINUTE
export const DAY = 24 * HOUR

const clock = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'Europe/Berlin',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
})

export function berlin(at: number) {
  const parts = new Map(clock.formatToParts(at).map(({ type, value }) => [type, value]))
  return {
    day: `${parts.get('year')}-${parts.get('month')}-${parts.get('day')}`,
    time: `${parts.get('hour')}:${parts.get('minute')}`,
    hour: Number(parts.get('hour')),
  }
}

const shift = (at: number) => {
  const { day, time } = berlin(at)
  return Date.parse(`${day}T${time}:00Z`) - Math.floor(at / MINUTE) * MINUTE
}

export function fromBerlin(text: string) {
  const match = /^(\d{4}-\d{2}-\d{2})(?:[T ](\d{2}:\d{2}))?/.exec(text.trim())
  if (!match) return Number.NaN
  const plain = Date.parse(`${match[1]}T${match[2] ?? '00:00'}:00Z`)
  return plain - shift(plain - shift(plain))
}

export const addDays = (day: string, count: number) => new Date(Date.parse(`${day}T12:00:00Z`) + count * DAY).toISOString().slice(0, 10)

export function weekStart(week: string) {
  const match = /^(\d{4})-W(\d{2})$/.exec(week)
  if (!match) return Number.NaN
  const fourth = Date.UTC(Number(match[1]), 0, 4)
  return fourth - ((new Date(fourth).getUTCDay() + 6) % 7) * DAY + (Number(match[2]) - 1) * 7 * DAY
}
