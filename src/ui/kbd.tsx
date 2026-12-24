import { cn } from '../lib/cn.ts'
import { isMac } from '../lib/hooks.ts'

const names: Record<string, string> = {
  mod: isMac ? '⌘' : 'Strg',
  shift: isMac ? '⇧' : 'Umschalt',
  alt: isMac ? '⌥' : 'Alt',
  enter: isMac ? '↵' : 'Eingabe',
  escape: 'Esc',
  arrowup: '↑',
  arrowdown: '↓',
}

const keyParts = (combo: string) =>
  combo.split(' ').map((step) => (step === '+' ? ['+'] : step.split('+').map((part) => names[part.toLowerCase()] ?? part.toUpperCase())))

function Kbd({ children, inverted }: { children: string; inverted?: boolean }) {
  return (
    <kbd
      className={cn(
        'inline-flex h-4.5 min-w-4.5 items-center justify-center rounded px-1 font-sans text-2xs leading-none font-medium',
        inverted ? 'bg-black/12 text-black/70' : 'border border-line-strong bg-raised text-dim',
      )}
    >
      {children}
    </kbd>
  )
}

export function Keys({ combo, inverted, className }: { combo: string; inverted?: boolean; className?: string }) {
  return (
    <span className={cn('inline-flex shrink-0 items-center gap-1', className)}>
      {keyParts(combo).map((step, index) => (
        <span key={index} className="inline-flex items-center gap-0.5">
          {index > 0 && <span className="px-0.5 text-2xs text-dim">dann</span>}
          {step.map((part) => (
            <Kbd key={part} inverted={inverted}>
              {part}
            </Kbd>
          ))}
        </span>
      ))}
    </span>
  )
}
