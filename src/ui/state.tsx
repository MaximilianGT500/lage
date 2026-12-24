import { CircleAlert } from 'lucide-react'
import type { ReactNode } from 'react'
import { cn } from '../lib/cn.ts'
import { Button } from './button.tsx'

export const Skeleton = ({ className }: { className?: string }) => (
  <span aria-hidden="true" className={cn('block animate-pulse rounded bg-active', className)} />
)

interface EmptyProps {
  title: string
  body?: ReactNode
  icon?: ReactNode
  action?: ReactNode
  heading?: 'h1' | 'h2'
  className?: string
}

export function Empty({ title, body, icon, action, heading: Heading = 'h2', className }: EmptyProps) {
  return (
    <div className={cn('flex flex-col items-center justify-center px-6 py-16 text-center', className)}>
      {icon && <div className="mb-5 text-faint [&>svg]:size-6">{icon}</div>}
      <Heading className="text-lg font-medium tracking-tight">{title}</Heading>
      {body && <p className="mt-1.5 max-w-sm text-sm text-pretty text-dim">{body}</p>}
      {action && <div className="mt-5 flex flex-wrap justify-center gap-2">{action}</div>}
    </div>
  )
}

export function LoadError({ body, retry, className }: { body: string; retry?: () => void; className?: string }) {
  return (
    <Empty
      className={className}
      icon={<CircleAlert />}
      title="Das konnte nicht geladen werden"
      body={body}
      action={retry && <Button onClick={retry}>Erneut versuchen</Button>}
    />
  )
}

const notices = {
  info: 'border-line-strong bg-raised text-dim',
  warning: 'border-amber/30 bg-amber-soft text-amber',
  error: 'border-red/30 bg-red-soft text-red',
  success: 'border-green/30 bg-green-soft text-green',
} as const

interface NoticeProps {
  tone?: keyof typeof notices
  icon?: ReactNode
  title?: ReactNode
  action?: ReactNode
  className?: string
  children?: ReactNode
}

export function Notice({ tone = 'info', icon, title, action, className, children }: NoticeProps) {
  return (
    <div
      role={tone === 'error' ? 'alert' : undefined}
      className={cn('flex items-start gap-3 rounded-lg border px-3.5 py-3 text-sm', notices[tone], className)}
    >
      {icon && <span className="mt-0.5 shrink-0 [&_svg]:size-4">{icon}</span>}
      <div className="min-w-0 flex-1">
        {title && <p className="font-medium">{title}</p>}
        {children && <div className={cn('text-pretty', title && 'mt-0.5 opacity-85')}>{children}</div>}
      </div>
      {action && <div className="shrink-0">{action}</div>}
    </div>
  )
}
