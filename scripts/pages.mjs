import { spawn, spawnSync } from 'node:child_process'

const port = '4199'
const built = spawnSync(process.execPath, ['node_modules/vite/bin/vite.js', 'build', '--logLevel', 'error'], { stdio: 'inherit' })
if (built.status) process.exit(built.status)

const server = spawn(process.execPath, ['--disable-warning=ExperimentalWarning', 'server/index.ts'], {
  env: { ...process.env, DEMO: '1', PORT: port, REQUESTS_PER_MINUTE: '100000' },
  stdio: ['ignore', 'ignore', 'inherit'],
})
const base = `http://127.0.0.1:${port}`
const ready = async () => {
  const response = await fetch(`${base}/healthz`).catch(() => null)
  return Boolean((await response?.json())?.ready)
}
for (let attempt = 0; attempt < 60 && !(await ready()); attempt++) await new Promise((done) => setTimeout(done, 250))

const checked = spawnSync(process.execPath, ['scripts/check.mjs', ...process.argv.slice(2)], {
  env: { ...process.env, CHECK_URL: base },
  stdio: 'inherit',
})
server.kill()
process.exit(checked.status ?? 1)
