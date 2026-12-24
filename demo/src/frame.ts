import { addressOf } from '../../src/lib/address.ts'

const JENA = { latitude: 50.93, longitude: 11.59 }

function pointLinksIntoTheDemo(event: Event) {
  const link = (event.target as Element | null)?.closest?.('a[href^="/"]')
  if (link) link.setAttribute('href', addressOf(link.getAttribute('href')!))
}

for (const name of ['pointerover', 'pointerdown', 'focusin']) addEventListener(name, pointLinksIntoTheDemo, { capture: true })
addEventListener('hashchange', () => dispatchEvent(new PopStateEvent('popstate')))

Object.defineProperty(navigator, 'geolocation', {
  configurable: true,
  value: { getCurrentPosition: (found: PositionCallback) => setTimeout(() => found({ coords: JENA } as GeolocationPosition), 400) },
})
