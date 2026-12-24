import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { existsSync, mkdtempSync, rmSync, statSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test, type TestContext } from 'node:test'
import { version } from '../server/files.ts'
import { openStore } from '../server/store.ts'

const path = (name: string) => new URL(`../server/${name}`, import.meta.url).pathname

function folder(t: TestContext) {
  const dir = mkdtempSync(join(tmpdir(), 'lage-cli-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  return dir
}

function lage(dir: string, args: string[], input: Buffer | null = null, env: NodeJS.ProcessEnv = {}) {
  return new Promise<{ code: number; stdout: Buffer; text: string; stderr: string }>((done) => {
    const child = spawn(process.execPath, ['--disable-warning=ExperimentalWarning', path('cli.ts'), ...args], {
      env: { ...process.env, ...env, DATABASE: join(dir, 'lage.db') },
    })
    const chunks: Buffer[] = []
    let stderr = ''
    child.stdout.on('data', (chunk: Buffer) => chunks.push(chunk))
    child.stderr.on('data', (chunk: Buffer) => (stderr += chunk.toString()))
    child.on('close', (code) => {
      const stdout = Buffer.concat(chunks)
      done({ code: code ?? 1, stdout, text: stdout.toString(), stderr })
    })
    child.stdin.end(input ?? '')
  })
}

const day = Date.UTC(2026, 11, 24)

test('eine Sicherung lässt sich im laufenden Betrieb ziehen und woanders einspielen', async (t) => {
  const [here, there] = [folder(t), folder(t)]
  const store = openStore(join(here, 'lage.db'))
  store.add('gas.level', day, 43.7)
  const saved = await lage(here, ['backup'])
  assert.equal(saved.code, 0, saved.stderr)

  const busy = await lage(here, ['restore'], saved.stdout)
  assert.equal(busy.code, 1)
  assert.match(busy.stderr, /Lage läuft noch/)
  store.close()

  const first = await lage(there, ['restore'], saved.stdout)
  assert.equal(first.text, 'Die Sicherung ist eingespielt.\n', first.stderr)
  const copy = openStore(join(there, 'lage.db'))
  assert.deepEqual(copy.read('gas.level', 0), [{ at: day, value: 43.7 }])
  copy.add('gas.level', day + 1, 43.6)
  copy.close()

  const again = await lage(there, ['restore'], saved.stdout)
  assert.match(again.text, /bleibt als lage\.db\.vorher erhalten/)
  assert.ok(existsSync(join(there, 'lage.db.vorher')))
  assert.equal(statSync(join(there, 'lage.db')).mode & 0o077, 0)
})

test('eine unbrauchbare Datei verändert nichts', async (t) => {
  const dir = folder(t)
  const store = openStore(join(dir, 'lage.db'))
  store.add('gas.level', day, 43.7)
  store.close()
  const result = await lage(dir, ['restore'], Buffer.from('kein Archiv'))
  assert.equal(result.code, 1)
  assert.match(result.stderr, /Das Archiv ließ sich nicht lesen/)
  const after = openStore(join(dir, 'lage.db'))
  assert.equal(after.read('gas.level', 0).length, 1)
  after.close()
})

test('ohne Datenbank, ohne Server und bei Tippfehlern gibt es klare Meldungen', async (t) => {
  const dir = folder(t)
  assert.equal((await lage(dir, ['version'])).text, `${version}\n`)
  assert.match((await lage(dir, ['backup'])).stderr, /liegt noch keine Datenbank/)
  assert.match((await lage(dir, ['sources'], null, { PORT: '1' })).stderr, /läuft gerade nicht/)
  assert.match((await lage(dir, ['quatsch'])).stderr, /Den Befehl „quatsch“ gibt es nicht/)
  assert.match((await lage(dir, ['quatsch'], null, { LAGE_LANGUAGE: 'en' })).stderr, /There is no command “quatsch”/)
})

test('der Befehl für die Quellen fragt den laufenden Server', async (t) => {
  const dir = folder(t)
  const port = '8198'
  const server = spawn(process.execPath, ['--disable-warning=ExperimentalWarning', path('index.ts'), '--demo'], {
    env: { ...process.env, PORT: port, HOST: '127.0.0.1' },
    stdio: 'ignore',
  })
  t.after(() => server.kill())
  const ready = async () =>
    ((await (await fetch(`http://127.0.0.1:${port}/healthz`).catch(() => null))?.json()) as { ready: boolean } | undefined)?.ready
  for (let attempt = 0; attempt < 80 && !(await ready()); attempt++) await new Promise((done) => setTimeout(done, 250))
  assert.equal((await lage(dir, ['sources', '--short'], null, { PORT: port })).text, '28 von 28 liefern\n')
  const { text } = await lage(dir, ['sources'], null, { PORT: port })
  assert.match(text, /^✓ {2}vor \d+ Sek\. +Spritpreise$/m)
  assert.match(text, /28 von 28 Quellen liefern gerade\./)
})
