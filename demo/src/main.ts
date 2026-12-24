import '../../src/styles.css'
import { loadFiles } from './shims/files.ts'

async function open() {
  await loadFiles()
  const { begin } = await import('./begin.ts')
  await begin()
}

void open()
