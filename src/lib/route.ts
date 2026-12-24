import { useMemo, useSyncExternalStore } from 'react'
import { addressOf, currentPath } from './address.ts'

const subscribe = (listener: () => void) => {
  addEventListener('popstate', listener)
  return () => removeEventListener('popstate', listener)
}

export function useRoute() {
  const raw = useSyncExternalStore(subscribe, currentPath)
  return useMemo(() => {
    const [path = '/', query = ''] = raw.split('?')
    return { path, params: Object.fromEntries(new URLSearchParams(query)) as Record<string, string> }
  }, [raw])
}

export function href(path: string, params: Record<string, string | undefined> = {}) {
  const query = new URLSearchParams()
  for (const [key, value] of Object.entries(params)) if (value) query.set(key, value)
  return `${path}${query.size ? `?${query}` : ''}`
}

export function go(target: string, replace = false) {
  history[replace ? 'replaceState' : 'pushState'](null, '', addressOf(target))
  dispatchEvent(new PopStateEvent('popstate'))
}

export function followLinks(event: MouseEvent) {
  if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
  const link = (event.target as Element).closest?.('a[href]')
  if (!(link instanceof HTMLAnchorElement) || link.target || link.download || link.origin !== location.origin) return
  if (link.hash && link.pathname + link.search === location.pathname + location.search) return
  event.preventDefault()
  if (link.pathname + link.search !== currentPath()) go(link.pathname + link.search)
}
