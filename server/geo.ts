import type { Place } from '../shared/types.ts'
import { dataFile } from './files.ts'

type Ring = [number, number][]

interface StateShape {
  code: string
  name: string
  polygons: Ring[][]
}

export const states = dataFile<StateShape[]>('states.json')
export const stateCodes = new Set(states.map((state) => state.code))

const rows = dataFile<[string, string, string, number, number, number][]>('places.json')
const places = rows.map(([code, name, state, lat, lng]): Place => ({ code, name, state, lat, lng }))

function inside(ring: Ring, x: number, y: number) {
  let hit = false
  for (let index = 0, last = ring.length - 1; index < ring.length; last = index++) {
    const [ax, ay] = ring[index]!
    const [bx, by] = ring[last]!
    if (ay > y !== by > y && x < ((bx - ax) * (y - ay)) / (by - ay) + ax) hit = !hit
  }
  return hit
}

const covers = (state: StateShape, x: number, y: number) =>
  state.polygons.some(([outer, ...holes]) => inside(outer!, x, y) && !holes.some((hole) => inside(hole, x, y)))

export const stateAt = (lng: number, lat: number) => states.find((state) => covers(state, lng, lat))?.code ?? null

export function statesOf(rings: Ring[]) {
  const counts = new Map<string, number>()
  let total = 0
  for (const ring of rings) {
    const every = Math.max(1, Math.floor(ring.length / 24))
    for (let index = 0; index < ring.length; index += every) {
      const code = stateAt(...ring[index]!)
      if (!code) continue
      total++
      counts.set(code, (counts.get(code) ?? 0) + 1)
    }
    const code = stateAt(...middle([ring])!)
    if (code) {
      total += 3
      counts.set(code, (counts.get(code) ?? 0) + 3)
    }
  }
  return [...counts]
    .filter(([, hits]) => hits / total > 0.05)
    .map(([code]) => code)
    .sort()
}

export function middle(rings: Ring[]): [number, number] | null {
  const ring = rings.toSorted((left, right) => right.length - left.length)[0]
  if (!ring?.length) return null
  const xs = ring.map(([x]) => x)
  const ys = ring.map(([, y]) => y)
  return [(Math.min(...xs) + Math.max(...xs)) / 2, (Math.min(...ys) + Math.max(...ys)) / 2]
}

export function thin(ring: Ring, most = 60): Ring {
  const every = Math.max(1, Math.ceil(ring.length / most))
  return ring.filter((_, index) => index % every === 0).map(([x, y]) => [Math.round(x * 1000) / 1000, Math.round(y * 1000) / 1000])
}

export function distance(fromLat: number, fromLng: number, toLat: number, toLng: number) {
  const rad = Math.PI / 180
  const half =
    Math.sin(((toLat - fromLat) * rad) / 2) ** 2 +
    Math.cos(fromLat * rad) * Math.cos(toLat * rad) * Math.sin(((toLng - fromLng) * rad) / 2) ** 2
  return 12_742 * Math.asin(Math.sqrt(half))
}

const plain = (value: string) =>
  value
    .toLocaleLowerCase('de')
    .replaceAll('ä', 'ae')
    .replaceAll('ö', 'oe')
    .replaceAll('ü', 'ue')
    .replaceAll('ß', 'ss')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()

const indexed = places.map((place, index) => ({ place, name: plain(place.name), weight: rows[index]![5] }))

export function findPlaces(query: string, limit = 8) {
  const code = /^\s*(\d{2,5})\b/.exec(query)?.[1]
  const name = plain(query.replace(/^\s*\d+/, ''))
  if (!code && name.length < 2) return []
  const seen = new Set<string>()
  return indexed
    .filter(
      (entry) => (!code || entry.place.code.startsWith(code)) && (!name || entry.name.startsWith(name) || entry.name.includes(` ${name}`)),
    )
    .map((entry) => ({
      ...entry,
      rank: entry.name === name ? 0 : new RegExp(`^${name}\\b`).test(entry.name) ? 1 : entry.name.startsWith(name) ? 2 : 3,
    }))
    .sort(
      (left, right) =>
        left.rank - right.rank ||
        right.weight - left.weight ||
        left.name.length - right.name.length ||
        left.place.code.localeCompare(right.place.code),
    )
    .filter(({ place }) => {
      const key = code ? place.code + place.name : place.name + place.state
      if (seen.has(key)) return false
      seen.add(key)
      return true
    })
    .slice(0, limit)
    .map((entry) => entry.place)
}

export function nearestPlace(lat: number, lng: number): Place | null {
  let best: Place | null = null
  let gap = 60
  for (const place of places) {
    if (Math.abs(place.lat - lat) > 0.6 || Math.abs(place.lng - lng) > 0.9) continue
    const away = distance(lat, lng, place.lat, place.lng)
    if (away >= gap) continue
    gap = away
    best = place
  }
  return best
}
