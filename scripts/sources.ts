import { config } from '../server/config.ts'
import { openStore } from '../server/store.ts'
import { createSystem } from '../server/system.ts'

const store = openStore(':memory:')
const { hub } = createSystem(store, () => undefined)
let failed = 0

for (const { id, name, configured } of hub.list()) {
  if (!configured) {
    console.log(`–   ${name}: kein Schlüssel in TANKERKOENIG_KEY`)
    continue
  }
  const start = performance.now()
  await hub.refresh(id)
  const { error } = hub.info(id)
  if (error) failed++
  console.log(`${error ? 'NEIN' : 'ok  '} ${name}: ${error ?? `${Math.round(performance.now() - start)} ms`}`)
}

console.log(failed ? `\n${failed} Quellen antworten nicht.` : `\nAlle Quellen antworten${config.demo ? ' mit Demodaten' : ''}.`)
store.close()
process.exit(failed ? 1 : 0)
