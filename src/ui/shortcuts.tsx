import { useShortcuts } from '../lib/hooks.ts'
import { createStore, useStore } from '../lib/store.ts'
import { Dialog } from './dialog.tsx'
import { Keys } from './kbd.tsx'

export interface ShortcutGroup {
  title: string
  entries: [combo: string, label: string][]
}

export const help = createStore(false)

export function ShortcutsDialog({ groups }: { groups: ShortcutGroup[] }) {
  const open = useStore(help)
  useShortcuts({ '?': () => help.set(true) })
  return (
    <Dialog open={open} onOpenChange={help.set} title="Tastenkürzel" size="lg">
      <div className="columns-1 gap-10 sm:columns-2">
        {groups.map((group) => (
          <section key={group.title} className="mb-6 break-inside-avoid">
            <h3 className="mb-1 text-sm font-medium">{group.title}</h3>
            <dl>
              {group.entries.map(([combo, label]) => (
                <div key={combo + label} className="flex h-8 items-center justify-between gap-4 border-b text-sm last:border-0">
                  <dt className="truncate text-dim">{label}</dt>
                  <dd>
                    <Keys combo={combo} />
                  </dd>
                </div>
              ))}
            </dl>
          </section>
        ))}
      </div>
    </Dialog>
  )
}
