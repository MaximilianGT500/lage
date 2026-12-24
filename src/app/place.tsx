import { LocateFixed, MapPin } from 'lucide-react'
import { useState } from 'react'
import { toast } from 'sonner'
import { stateNames } from '../../shared/states.ts'
import type { Place } from '../../shared/types.ts'
import { request, useData } from '../lib/data.ts'
import { cn } from '../lib/cn.ts'
import { useDebounced } from '../lib/hooks.ts'
import { go, href, useRoute } from '../lib/route.ts'
import { persisted, useStore } from '../lib/store.ts'
import { Button } from '../ui/button.tsx'
import { Picker, PickerField } from '../ui/picker.tsx'

const lastPlace = persisted<{ code: string; name: string } | null>('last-place', null)

export function usePlace(path: string) {
  const { params } = useRoute()
  const remembered = useStore(lastPlace)
  const code = /^\d{5}$/.test(params.plz ?? '') ? params.plz : undefined
  const found = useData<Place[]>(code && remembered?.code !== code ? `/data/places?q=${code}` : null)
  const name = remembered?.code === code ? remembered?.name : found.data?.[0]?.name
  const set = (patch: Record<string, string | undefined>) => go(href(path, { ...params, ...patch }), true)
  const pick = (place: Pick<Place, 'code' | 'name'>) => {
    lastPlace.set({ code: place.code, name: place.name })
    set({ plz: place.code })
  }
  return { params, code, name, remembered, set, pick }
}

export function PlaceField({ code, name, onPick }: { code: string | undefined; name: string | undefined; onPick: (place: Place) => void }) {
  const [query, setQuery] = useState('')
  const [locating, setLocating] = useState(false)
  const settled = useDebounced(query.trim(), 180)
  const { data } = useData<Place[]>(settled.length > 1 ? `/data/places?q=${encodeURIComponent(settled)}` : null)
  const places = settled.length > 1 ? (data ?? []) : []
  const locate = () => {
    if (!('geolocation' in navigator)) {
      toast.error('Dein Browser kennt keinen Standort. Gib den Ort von Hand ein.')
      return
    }
    setLocating(true)
    navigator.geolocation.getCurrentPosition(
      ({ coords }) =>
        void request<Place[]>(`/data/places?lat=${coords.latitude.toFixed(2)}&lng=${coords.longitude.toFixed(2)}`)
          .then(({ data: [place] }) => (place ? onPick(place) : toast.error('Dein Standort liegt nicht in Deutschland.')))
          .catch(() => toast.error('Der Ort ließ sich nicht bestimmen. Gib ihn von Hand ein.'))
          .finally(() => setLocating(false)),
      () => {
        setLocating(false)
        toast.error('Der Standort ist nicht freigegeben. Gib den Ort von Hand ein.')
      },
      { timeout: 10_000, maximumAge: 300_000 },
    )
  }
  return (
    <div className="flex w-full gap-2 sm:w-auto">
      <Picker
        remote
        searchable
        items={places.map((place) => ({
          value: `${place.code}|${place.name}`,
          label: `${place.code} ${place.name}`,
          hint: stateNames[place.state],
        }))}
        value={undefined}
        query={query}
        onQueryChange={setQuery}
        onChange={(value) => {
          const place = places.find((entry) => `${entry.code}|${entry.name}` === value)
          if (place) onPick(place)
        }}
        placeholder="Ort oder Postleitzahl"
        empty={query.trim().length > 1 ? 'Diesen Ort gibt es nicht.' : 'Tipp mindestens zwei Zeichen.'}
        className="w-80 max-w-[calc(100vw-2rem)]"
        trigger={
          <PickerField className="h-8 text-sm sm:w-72 touch:h-10">
            <MapPin className="size-4 shrink-0 text-faint" />
            <span className={cn('min-w-0 flex-1 truncate', !code && 'text-faint')}>
              {code ? `${code} ${name ?? ''}` : 'Ort oder Postleitzahl'}
            </span>
          </PickerField>
        }
      />
      <Button icon={<LocateFixed />} loading={locating} onClick={locate} aria-label="Standort verwenden">
        <span className="max-sm:sr-only">Standort</span>
      </Button>
    </div>
  )
}
