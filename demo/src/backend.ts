import { createApp } from '../../server/app.ts'
import { config } from '../../server/config.ts'
import { answer, seed } from '../../server/demo/upstream.ts'
import { useFetcher } from '../../server/http.ts'
import { openStore } from '../../server/store.ts'
import { createSystem } from '../../server/system.ts'

export async function openBackend() {
  config.tankerkoenigKey = 'demo'
  config.stationGapSeconds = 0
  config.requestsPerMinute = 100_000
  useFetcher(answer)
  const store = openStore(':memory:')
  seed(store)
  const { hub, search, forecast } = createSystem(store, () => undefined)
  const app = createApp({ hub, store, search, forecast, allow: () => true })
  await Promise.all(hub.list().map(({ id }) => hub.refresh(id)))
  hub.start()

  class Feed extends EventTarget {
    readonly #stop: () => void

    constructor(_url: string) {
      super()
      queueMicrotask(() => this.#say('ready', {}))
      this.#stop = hub.subscribe((id) => this.#say('update', { sources: [id] }))
    }

    close() {
      this.#stop()
    }

    #say(name: string, payload: unknown) {
      this.dispatchEvent(new MessageEvent(name, { data: JSON.stringify(payload) }))
    }
  }

  return { ask: (path: string) => app.request(path), Feed }
}
