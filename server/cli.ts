import { spawn } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, renameSync, rmSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { backup, DatabaseSync } from 'node:sqlite'
import { pipeline } from 'node:stream/promises'
import type { Answer, SourceInfo } from '../shared/types.ts'
import { config } from './config.ts'
import { version } from './files.ts'

process.umask(0o077)

const database = resolve(config.database)
const folder = dirname(database)
const english = process.env.LAGE_LANGUAGE === 'en'
const say = (german: string, foreign: string) => (english ? foreign : german)

class Problem extends Error {}

const out = (text: string) => process.stdout.write(`${text}\n`)
const note = (text: string) => process.stderr.write(`${text}\n`)

function age(at: number) {
  const seconds = Math.max(0, Math.round((Date.now() - at) / 1000))
  const [count, german, foreign] =
    seconds < 60
      ? [seconds, 'Sek.', 's']
      : seconds < 5400
        ? [Math.round(seconds / 60), 'Min.', 'min']
        : [Math.round(seconds / 3600), 'Std.', 'h']
  return say(`vor ${count} ${german}`, `${count} ${foreign} ago`)
}

const delivers = (source: SourceInfo) => source.configured && !source.error && !source.stale

function line(source: SourceInfo) {
  const mark = delivers(source) ? '✓' : source.configured ? '✗' : '!'
  const last = source.updatedAt ? age(source.updatedAt) : say('noch nie', 'never')
  const reason = source.configured
    ? source.error
    : say('Es fehlt der Schlüssel in TANKERKOENIG_KEY', 'The key in TANKERKOENIG_KEY is missing')
  return `${mark}  ${last.padEnd(13)}${source.what}${reason ? `: ${reason}` : ''}`
}

async function sources(short: boolean) {
  const response = await fetch(`http://127.0.0.1:${config.port}/data/sources`, { headers: { 'sec-fetch-site': 'same-origin' } }).catch(
    () => null,
  )
  if (!response?.ok) throw new Problem(say('Lage läuft gerade nicht. Starte es zuerst.', 'Lage is not running right now. Start it first.'))
  const { data } = (await response.json()) as Answer<SourceInfo[]>
  const good = data.filter(delivers).length
  if (short) return out(say(`${good} von ${data.length} liefern`, `${good} of ${data.length} deliver`))
  for (const source of data) out(line(source))
  out(say(`\n${good} von ${data.length} Quellen liefern gerade.`, `\n${good} of ${data.length} sources deliver right now.`))
}

function tar(args: string[], output: NodeJS.WritableStream | null = null) {
  return new Promise<void>((done, failed) => {
    const child = spawn('tar', args, { stdio: ['inherit', output ? 'pipe' : 'inherit', 'inherit'] })
    const written = output && child.stdout ? pipeline(child.stdout, output) : Promise.resolve()
    child.on('error', () =>
      failed(new Problem(say('Das Programm „tar“ fehlt auf diesem System.', 'The program “tar” is missing on this system.'))),
    )
    child.on('close', (code) => {
      if (code === 0) written.then(done, failed)
      else failed(new Problem(say('Das Archiv ließ sich nicht lesen oder schreiben.', 'The archive could not be read or written.')))
    })
  })
}

async function inWorkDir<T>(work: (dir: string) => Promise<T>) {
  mkdirSync(folder, { recursive: true })
  const dir = mkdtempSync(join(folder, '.sicherung-'))
  try {
    return await work(dir)
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
}

async function save() {
  if (process.stdout.isTTY)
    throw new Problem(
      say(
        'Leite die Ausgabe in eine Datei um, zum Beispiel: lage backup > lage.tar.gz',
        'Redirect the output to a file, for example: lage backup > lage.tar.gz',
      ),
    )
  if (!existsSync(database))
    throw new Problem(
      say(`In ${folder} liegt noch keine Datenbank. Starte Lage zuerst.`, `There is no database in ${folder} yet. Start Lage first.`),
    )
  await inWorkDir(async (dir) => {
    const source = new DatabaseSync(database)
    source.exec('pragma busy_timeout = 5000')
    await backup(source, join(dir, 'lage.db'))
    source.close()
    await tar(['-czf', '-', '-C', dir, 'lage.db'], process.stdout)
  })
}

function inspect(path: string) {
  try {
    const db = new DatabaseSync(path, { readOnly: true })
    const sound = db.prepare('pragma integrity_check').get()?.integrity_check === 'ok'
    db.prepare('select series, at, value from samples limit 1').get()
    db.close()
    if (sound) return
  } catch {
    throw new Problem(
      say(
        'In dem Archiv steckt keine Sicherung von Lage. Es wurde nichts verändert.',
        'The archive holds no backup of Lage. Nothing was changed.',
      ),
    )
  }
  throw new Problem(
    say(
      'Die Datenbank in der Sicherung ist beschädigt. Es wurde nichts verändert.',
      'The database in the backup is damaged. Nothing was changed.',
    ),
  )
}

async function restore(force: boolean) {
  if (process.stdin.isTTY)
    throw new Problem(
      say(
        'Gib die Sicherung als Eingabe mit, zum Beispiel: lage restore < lage.tar.gz',
        'Pass the backup as input, for example: lage restore < lage.tar.gz',
      ),
    )
  if (existsSync(`${database}-shm`) && !force)
    throw new Problem(
      say(
        'Lage läuft noch. Halte es zuerst an. Ist es abgestürzt, hilft: lage restore --force < lage.tar.gz',
        'Lage is still running. Stop it first. If it crashed, use: lage restore --force < lage.tar.gz',
      ),
    )
  const kept = existsSync(database)
  await inWorkDir(async (dir) => {
    await tar(['-xzf', '-', '--no-same-owner', '-C', dir])
    const fresh = join(dir, 'lage.db')
    inspect(fresh)
    for (const suffix of ['', '-wal', '-shm']) {
      rmSync(`${database}.vorher${suffix}`, { force: true })
      if (existsSync(`${database}${suffix}`)) renameSync(`${database}${suffix}`, `${database}.vorher${suffix}`)
    }
    renameSync(fresh, database)
  })
  out(
    kept
      ? say(
          'Die Sicherung ist eingespielt. Der Stand davor bleibt als lage.db.vorher erhalten.',
          'The backup is restored. The state before is kept as lage.db.vorher.',
        )
      : say('Die Sicherung ist eingespielt.', 'The backup is restored.'),
  )
}

const help = say(
  `Lage auf der Kommandozeile

  lage sources                      Zeigen, welche Quellen gerade liefern
  lage backup > datei.tar.gz        Datenbank sichern, Lage läuft dabei weiter
  lage restore < datei.tar.gz       Sicherung einspielen, Lage muss dafür angehalten sein
  lage version                      Version anzeigen
  lage help                         Diese Hilfe`,
  `Lage on the command line

  lage sources                      Show which sources deliver right now
  lage backup > file.tar.gz         Back up the database while Lage keeps running
  lage restore < file.tar.gz        Restore a backup, Lage has to be stopped for that
  lage version                      Show the version
  lage help                         This help`,
)

const [command = 'help', ...rest] = process.argv.slice(2)

try {
  switch (command) {
    case 'sources':
      await sources(rest.includes('--short'))
      break
    case 'backup':
      await save()
      break
    case 'restore':
      await restore(rest.includes('--force'))
      break
    case 'version':
      out(version)
      break
    case 'help':
    case '--help':
    case '-h':
      out(help)
      break
    default:
      throw new Problem(
        say(
          `Den Befehl „${command}“ gibt es nicht. Alle Befehle zeigt: lage help`,
          `There is no command “${command}”. All commands are listed by: lage help`,
        ),
      )
  }
} catch (cause) {
  note(cause instanceof Problem ? cause.message : say(`Unerwarteter Fehler: ${String(cause)}`, `Unexpected error: ${String(cause)}`))
  process.exitCode = 1
}
