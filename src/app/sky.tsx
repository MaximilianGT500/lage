import {
  CircleHelp,
  Cloud,
  CloudDrizzle,
  CloudFog,
  CloudHail,
  CloudLightning,
  CloudMoon,
  CloudRain,
  CloudSnow,
  CloudSun,
  Moon,
  Sun,
  Wind,
  type LucideIcon,
} from 'lucide-react'
import type { Sky } from '../../shared/types.ts'
import { cn } from '../lib/cn.ts'

export const skyNames: Record<Sky, string> = {
  clear: 'Klar',
  partly: 'Wolkig',
  cloudy: 'Bedeckt',
  fog: 'Nebel',
  wind: 'Windig',
  rain: 'Regen',
  sleet: 'Schneeregen',
  snow: 'Schnee',
  hail: 'Hagel',
  thunder: 'Gewitter',
  unknown: 'Ohne Angabe',
}

const icons: Record<Sky, LucideIcon> = {
  clear: Sun,
  partly: CloudSun,
  cloudy: Cloud,
  fog: CloudFog,
  wind: Wind,
  rain: CloudRain,
  sleet: CloudDrizzle,
  snow: CloudSnow,
  hail: CloudHail,
  thunder: CloudLightning,
  unknown: CircleHelp,
}

export function SkyIcon({ sky, night, className }: { sky: Sky; night?: boolean; className?: string }) {
  const Icon = night && sky === 'clear' ? Moon : night && sky === 'partly' ? CloudMoon : icons[sky]
  return <Icon aria-hidden="true" className={cn('size-4 shrink-0 text-faint', className)} />
}

export const SkyWord = ({ sky, night, short, className }: { sky: Sky; night?: boolean; short?: boolean; className?: string }) => (
  <span className={cn('flex min-w-0 items-center gap-2', className)}>
    <SkyIcon sky={sky} night={night} />
    <span className={cn('truncate', short && 'max-md:sr-only')}>{skyNames[sky]}</span>
  </span>
)
