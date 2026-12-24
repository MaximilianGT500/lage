import { X } from 'lucide-react'
import type { ReactNode } from 'react'
import { Button } from './button.tsx'
import { Picker, type PickerItem } from './picker.tsx'

export const FilterBar = ({ onReset, children }: { onReset: () => void; children: ReactNode }) => (
  <div className="flex min-h-11 flex-wrap items-center gap-1.5 border-b px-3 py-1.5 sm:px-4">
    {children}
    <Button size="sm" variant="ghost" onClick={onReset}>
      Zurücksetzen
    </Button>
  </div>
)

interface FilterChipProps {
  label: string
  items: PickerItem<string>[]
  value: string[]
  open: boolean
  onOpenChange: (open: boolean) => void
  onChange: (value: string[]) => void
  onRemove: () => void
}

export function FilterChip({ label, items, value, open, onOpenChange, onChange, onRemove }: FilterChipProps) {
  const chosen = value.map((entry) => items.find((item) => item.value === entry)?.label ?? 'Unbekannt')
  const shown = chosen.length > 2 ? `${chosen.slice(0, 2).join(', ')} +${chosen.length - 2}` : chosen.join(', ') || '…'
  return (
    <span className="inline-flex h-7 max-w-full items-stretch rounded-md border border-line-strong text-xs touch:h-10">
      <Picker
        multiple
        items={items}
        value={value}
        onChange={onChange}
        open={open}
        onOpenChange={onOpenChange}
        placeholder={`${label} filtern`}
        trigger={
          <button
            type="button"
            className="flex h-full min-w-0 items-center gap-1 rounded-l-md px-2 hover:bg-hover data-popup-open:bg-active"
          >
            <span className="text-dim">{label}</span>
            <span className="max-w-48 truncate text-fg">{shown}</span>
          </button>
        }
      />
      <button
        type="button"
        aria-label={`Filter ${label} entfernen`}
        onClick={onRemove}
        className="flex w-7 items-center justify-center rounded-r-md border-l text-faint hover:bg-hover hover:text-fg touch:w-10"
      >
        <X className="size-3.5" />
      </button>
    </span>
  )
}
