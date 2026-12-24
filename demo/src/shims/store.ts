import type { Sample, Store } from '../../../server/store.ts'

export function openStore(_path: string): Store {
  const series = new Map<string, Map<number, number>>()
  const add = (name: string, at: number, value: number) => {
    const samples = series.get(name) ?? new Map<number, number>()
    series.set(name, samples.set(at, value))
  }
  const read = (name: string, from: number): Sample[] =>
    [...(series.get(name) ?? [])]
      .filter(([at]) => at >= from)
      .map(([at, value]) => ({ at, value }))
      .sort((left, right) => left.at - right.at)
  return {
    add,
    addAll: (samples) => samples.forEach(({ series: name, at, value }) => add(name, at, value)),
    read,
    near: (name, at, tolerance) =>
      read(name, at - tolerance)
        .filter((sample) => sample.at <= at + tolerance)
        .sort((left, right) => Math.abs(left.at - at) - Math.abs(right.at - at))[0]?.value ?? null,
    prune: (prefix, before) => {
      for (const [name, samples] of series)
        if (name.startsWith(prefix)) for (const at of samples.keys()) if (at < before) samples.delete(at)
    },
    close: () => series.clear(),
  }
}
