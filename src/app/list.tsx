import { useState } from 'react'
import { number } from '../lib/format.ts'
import { go, href, useRoute } from '../lib/route.ts'
import { Button } from '../ui/button.tsx'

export const PAGE = 60

export const matches = (text: string, ...values: (string | null)[]) =>
  values.join(' ').toLocaleLowerCase('de').includes(text.trim().toLocaleLowerCase('de'))

export function useSearch(path: string) {
  const { params } = useRoute()
  const [text, setText] = useState(params.q ?? '')
  return {
    params,
    text,
    search: (next: string) => {
      setText(next)
      go(href(path, { ...params, q: next.trim() || undefined }), true)
    },
    set: (patch: Record<string, string | undefined>) => go(href(path, { ...params, ...patch }), true),
    reset: () => {
      setText('')
      go(path, true)
    },
  }
}

export function Rest({ total, limit, step = PAGE, onMore }: { total: number; limit: number; step?: number; onMore: () => void }) {
  if (total <= limit) return null
  return (
    <div className="flex justify-center py-4">
      <Button onClick={onMore}>Weitere {number(Math.min(step, total - limit))} anzeigen</Button>
    </div>
  )
}
