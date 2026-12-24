import type { ReactNode } from 'react'
import { cn } from '../lib/cn.ts'
import { Button } from './button.tsx'

interface SettingsCardProps {
  title: string
  description?: ReactNode
  footer?: ReactNode
  actions?: ReactNode
  onSubmit?: () => void
  tone?: 'default' | 'danger'
  className?: string
  children?: ReactNode
}

export function SettingsCard({ title, description, footer, actions, onSubmit, tone = 'default', className, children }: SettingsCardProps) {
  const content = (
    <>
      <div className="p-5 sm:p-6">
        <div className="flex items-start justify-between gap-4">
          <div className="min-w-0">
            <h2 className="text-lg font-semibold tracking-tight">{title}</h2>
            {description && <div className="mt-1 max-w-[65ch] text-sm text-pretty text-dim">{description}</div>}
          </div>
          {actions}
        </div>
        {children && <div className="mt-5">{children}</div>}
      </div>
      {footer && (
        <footer
          className={cn(
            'flex min-h-14 flex-wrap items-center justify-between gap-3 rounded-b-lg border-t px-5 py-3 text-sm text-dim sm:px-6',
            tone === 'danger' ? 'border-red/25 bg-red-soft' : 'bg-bg/60',
          )}
        >
          {footer}
        </footer>
      )}
    </>
  )
  const look = cn('block rounded-lg border bg-raised', tone === 'danger' && 'border-red/35', className)
  if (!onSubmit) return <section className={look}>{content}</section>
  return (
    <form
      noValidate
      className={look}
      onSubmit={(event) => {
        event.preventDefault()
        onSubmit()
      }}
    >
      {content}
    </form>
  )
}

export const SaveBar = ({
  dirty,
  busy,
  hint,
  label = 'Speichern',
}: {
  dirty: boolean
  busy?: boolean
  hint?: ReactNode
  label?: string
}) => (
  <>
    <span className="max-w-[60ch] text-pretty">{hint}</span>
    <Button type="submit" variant="primary" disabled={!dirty} loading={busy} className="ml-auto">
      {label}
    </Button>
  </>
)
