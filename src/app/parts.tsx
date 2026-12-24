import { TriangleAlert } from 'lucide-react'
import type { ReactNode } from 'react'
import type { Answer } from '../../shared/types.ts'
import type { DataError } from '../lib/data.ts'
import { cn } from '../lib/cn.ts'
import { fullDate, relative } from '../lib/format.ts'
import { useNow } from '../lib/hooks.ts'
import { Time } from '../ui/marks.tsx'
import { LoadError, Notice, Skeleton } from '../ui/state.tsx'

export function Fetched({ value, what = 'Abgerufen' }: { value: number; what?: string }) {
  const text = relative(value, useNow())
  return (
    <span title={fullDate(value)}>
      {what} {text.endsWith('.') ? text : `${text}.`}
    </span>
  )
}

const quiet = 'tap underline decoration-line-strong underline-offset-3 hover:text-fg'

export const License = ({ license, licenseUrl }: { license: string; licenseUrl?: string | null }) =>
  licenseUrl ? (
    <a href={licenseUrl} target="_blank" rel="noreferrer" className={quiet}>
      {license}
    </a>
  ) : (
    license
  )

export function Origin({ answer, children }: { answer: Answer<unknown> | null; children?: ReactNode }) {
  if (!answer) return null
  const { name, url, license, licenseUrl } = answer.source
  return (
    <p className="mt-10 border-t pt-4 text-xs text-pretty text-faint">
      {children} Quelle:{' '}
      <a href={url} target="_blank" rel="noreferrer" className={cn(quiet, 'text-dim')}>
        {name}
      </a>
      {license !== 'Eigene Daten' && (
        <>
          . Lizenz: <License license={license} licenseUrl={licenseUrl} />
        </>
      )}
      . {answer.updatedAt !== null && <Fetched value={answer.updatedAt} />}
    </p>
  )
}

export const Stale = ({ answer }: { answer: Answer<unknown> | null }) =>
  answer?.stale && answer.updatedAt !== null ? (
    <Notice tone="warning" icon={<TriangleAlert />} title="Diese Daten sind nicht mehr aktuell" className="mb-6">
      {answer.source.name} antwortet seit <Time value={answer.updatedAt} /> nicht mehr. Sobald die Quelle wieder da ist, aktualisiert sich
      die Seite.
    </Notice>
  ) : null

export function Loading({ rows = 6 }: { rows?: number }) {
  return (
    <div aria-busy="true" aria-label="Wird geladen">
      <div className="mb-10 grid grid-cols-2 border-y lg:grid-cols-4">
        {Array.from({ length: 4 }, (_, index) => (
          <div key={index} className="flex h-26 flex-col justify-center gap-3 px-1">
            <Skeleton className="h-3 w-20" />
            <Skeleton className="h-5 w-28" />
          </div>
        ))}
      </div>
      <RowsLoading rows={rows} />
    </div>
  )
}

export const RowsLoading = ({ rows = 6 }: { rows?: number }) =>
  Array.from({ length: rows }, (_, index) => (
    <div key={index} aria-hidden="true" className="flex h-15 items-center gap-3 border-b">
      <Skeleton className="size-4 rounded-full" />
      <Skeleton className={index % 2 ? 'h-3 w-1/3' : 'h-3 w-1/2'} />
      <Skeleton className="ml-auto h-3 w-12" />
    </div>
  ))

interface GateProps<T> {
  data: T | null
  error: DataError | null
  reload: () => void
  loading?: ReactNode
  small?: boolean
  children: (data: T) => ReactNode
}

export function Gate<T>({ data, error, reload, loading = <Loading />, small, children }: GateProps<T>) {
  if (data !== null) return children(data)
  if (error && small) return <p className="text-sm text-pretty text-dim">{error.message}</p>
  if (error) return <LoadError body={error.message} retry={reload} className="border-t" />
  return loading
}

export const Table = ({ head, children }: { head: ReactNode; children: ReactNode }) => (
  <>
    <div className="hidden h-9 items-center gap-4 border-b text-xs text-faint md:flex">{head}</div>
    <ul className="max-md:border-t">{children}</ul>
  </>
)

export const External = ({ href: target, children }: { href: string; children: ReactNode }) => (
  <a
    href={target}
    target="_blank"
    rel="noreferrer"
    className="text-fg underline decoration-line-strong underline-offset-3 hover:decoration-fg"
  >
    {children}
  </a>
)
