import type { ReactNode } from 'react'
import { cn } from '../lib/cn.ts'

export const CenterStage = ({ className, children }: { className?: string; children: ReactNode }) => (
  <main className="scroll-area relative flex h-full flex-col">
    <div
      aria-hidden="true"
      className="guides pointer-events-none absolute inset-0 [mask:radial-gradient(60rem_38rem_at_50%_40%,black_10%,transparent_75%)]"
    />
    <div className={cn('relative m-auto w-full max-w-xl px-4 py-10', className)}>{children}</div>
  </main>
)
