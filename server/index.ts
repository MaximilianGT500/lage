import { serve } from '@hono/node-server'
import { createApp } from './app.ts'
import { config } from './config.ts'
import { version } from './files.ts'
import { useFetcher } from './http.ts'
import { openStore } from './store.ts'
import { createSystem } from './system.ts'
import { DAY } from './time.ts'

if (config.demo) {
  const demo = await import('./demo/upstream.ts')
  config.tankerkoenigKey ||= 'demo'
  config.stationGapSeconds = 0
  config.database = ':memory:'
  useFetcher(demo.answer)
}

const store = openStore(config.database)
if (config.demo) (await import('./demo/upstream.ts')).seed(store)

const { hub, search, forecast } = createSystem(store)
const app = createApp({ hub, store, search, forecast })

const clean = () => {
  store.prune('probe.', Date.now() - 2 * DAY)
  store.prune('water.', Date.now() - 2 * DAY)
  store.prune('fuel.', Date.now() - 400 * DAY)
  store.prune('gas.', Date.now() - 800 * DAY)
}
clean()
setInterval(clean, DAY / 4).unref()

const server = serve({ fetch: app.fetch, port: config.port, hostname: config.host }, ({ port }) => {
  console.log(`Lage ${version} läuft auf http://localhost:${port}${config.demo ? ' mit Demodaten' : ''}`)
  if (!config.tankerkoenigKey)
    console.log('Ohne TANKERKOENIG_KEY gibt es keine Spritpreise. Kostenlos unter https://creativecommons.tankerkoenig.de/api-key')
})
hub.start()

const stop = () => {
  hub.stop()
  server.close(() => {
    store.close()
    process.exit(0)
  })
  if ('closeAllConnections' in server) server.closeAllConnections()
}
process.on('SIGINT', stop)
process.on('SIGTERM', stop)
