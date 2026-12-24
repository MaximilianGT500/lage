import { mkdirSync } from 'node:fs'
import { dirname } from 'node:path'
import { DatabaseSync } from 'node:sqlite'

export interface Sample {
  at: number
  value: number
}

export interface Store {
  add(series: string, at: number, value: number): void
  addAll(samples: (Sample & { series: string })[]): void
  read(series: string, from: number): Sample[]
  near(series: string, at: number, tolerance: number): number | null
  prune(prefix: string, before: number): void
  close(): void
}

export function openStore(path: string): Store {
  if (path !== ':memory:') mkdirSync(dirname(path), { recursive: true })
  const database = new DatabaseSync(path)
  database.exec(`
    pragma journal_mode = wal;
    pragma synchronous = normal;
    pragma busy_timeout = 3000;
    create table if not exists samples (
      series text not null,
      at integer not null,
      value real not null,
      primary key (series, at)
    ) without rowid;
  `)
  const insert = database.prepare('insert or replace into samples (series, at, value) values (?, ?, ?)')
  const select = database.prepare('select at, value from samples where series = ? and at >= ? order by at')
  const nearest = database.prepare('select value from samples where series = ? and at between ? and ? order by abs(at - ?) limit 1')
  const remove = database.prepare('delete from samples where series >= ? and series < ? and at < ?')
  return {
    add: (series, at, value) => void insert.run(series, at, value),
    addAll: (samples) => {
      database.exec('begin')
      try {
        for (const { series, at, value } of samples) insert.run(series, at, value)
        database.exec('commit')
      } catch (cause) {
        database.exec('rollback')
        throw cause
      }
    },
    read: (series, from) => select.all(series, from).map((row) => ({ at: Number(row.at), value: Number(row.value) })),
    near: (series, at, tolerance) => {
      const row = nearest.get(series, at - tolerance, at + tolerance, at)
      return row ? Number(row.value) : null
    },
    prune: (prefix, before) => void remove.run(prefix, `${prefix}\uffff`, before),
    close: () => database.close(),
  }
}
