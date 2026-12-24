import { Dialog } from '@base-ui/react/dialog'
import { Command as Cmdk } from 'cmdk'
import { Search } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { useShortcuts } from '../lib/hooks.ts'
import { createStore, useStore } from '../lib/store.ts'
import { Keys } from './kbd.tsx'

export interface Command {
  label: string
  icon?: ReactNode
  hint?: string
  keys?: string
  keywords?: string
  run: () => void
}

export const palette = createStore(false)

const heading =
  '[&_[cmdk-group-heading]]:px-3 [&_[cmdk-group-heading]]:pt-3 [&_[cmdk-group-heading]]:pb-1.5 [&_[cmdk-group-heading]]:text-xs [&_[cmdk-group-heading]]:text-faint'

export function Palette({ groups, placeholder }: { groups: { title: string; commands: Command[] }[]; placeholder: string }) {
  const open = useStore(palette)
  const [query, setQuery] = useState('')
  const change = (next: boolean) => {
    palette.set(next)
    if (!next) setQuery('')
  }
  useShortcuts({ 'mod+k': () => change(!open) })
  return (
    <Dialog.Root open={open} onOpenChange={change}>
      <Dialog.Portal>
        <Dialog.Backdrop className="fixed inset-0 z-40 bg-black/60 transition-opacity duration-120 data-ending-style:opacity-0 data-starting-style:opacity-0" />
        <Dialog.Popup className="fixed inset-x-3 top-3 z-50 mx-auto max-w-2xl overflow-hidden rounded-xl bg-raised shadow-popup outline-none transition-[opacity,transform] duration-120 ease-out data-ending-style:scale-[0.98] data-ending-style:opacity-0 data-starting-style:scale-[0.98] data-starting-style:opacity-0 sm:top-[12vh]">
          <Dialog.Title className="sr-only">Suche und Befehle</Dialog.Title>
          <Cmdk label="Suche und Befehle" loop>
            <div className="flex h-13 items-center gap-3 border-b px-4">
              <Search className="size-4 text-dim" />
              <Cmdk.Input
                value={query}
                onValueChange={setQuery}
                placeholder={placeholder}
                className="h-full min-w-0 flex-1 bg-transparent text-lg outline-none"
              />
              <Keys combo="escape" />
            </div>
            <Cmdk.List className="scroll-area max-h-[min(26rem,65dvh)] p-1.5">
              <Cmdk.Empty className="px-3 py-10 text-center text-sm text-dim">Nichts zu „{query}“ gefunden.</Cmdk.Empty>
              {groups.map((group) => (
                <Cmdk.Group key={group.title} heading={group.title} className={heading}>
                  {group.commands.map((command) => (
                    <Cmdk.Item
                      key={command.label}
                      value={`${group.title} ${command.label}`}
                      keywords={command.keywords ? [command.keywords] : []}
                      onSelect={() => {
                        change(false)
                        command.run()
                      }}
                      className="row-item min-h-10 cursor-pointer px-3"
                    >
                      {command.icon && (
                        <span className="flex size-4 shrink-0 items-center justify-center text-dim [&_svg]:size-4">{command.icon}</span>
                      )}
                      <span className="min-w-0 flex-1 truncate">
                        {command.label}
                        {command.hint && <span className="ml-2 text-dim">{command.hint}</span>}
                      </span>
                      {command.keys && <Keys combo={command.keys} className="touch:hidden" />}
                    </Cmdk.Item>
                  ))}
                </Cmdk.Group>
              ))}
            </Cmdk.List>
          </Cmdk>
        </Dialog.Popup>
      </Dialog.Portal>
    </Dialog.Root>
  )
}
