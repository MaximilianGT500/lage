import './frame.ts'
import { useTransport } from '../../src/lib/data.ts'
import { start } from '../../src/start.tsx'
import { openBackend } from './backend.ts'

export async function begin() {
  const { ask, Feed } = await openBackend()
  useTransport(ask)
  globalThis.EventSource = Feed as unknown as typeof EventSource
  start()
}
