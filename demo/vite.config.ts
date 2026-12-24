import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

const project = resolve(import.meta.dirname, '..')
const shim = (name: string) => resolve(import.meta.dirname, 'src/shims', name)
const { version } = JSON.parse(readFileSync(resolve(project, 'package.json'), 'utf8')) as { version: string }

const SHIMS: Record<string, string> = {
  [resolve(project, 'server/files.ts')]: shim('files.ts'),
  [resolve(project, 'server/store.ts')]: shim('store.ts'),
  [resolve(project, 'src/app/site.ts')]: shim('site.ts'),
  [resolve(project, 'src/lib/address.ts')]: shim('address.ts'),
}
const NODE = [
  'node:crypto',
  'node:dns/promises',
  'node:fs',
  'node:fs/promises',
  '@hono/node-server/conninfo',
  '@hono/node-server/serve-static',
]
const DATA = ['places.json', 'states.json']

export default defineConfig({
  root: import.meta.dirname,
  base: './',
  define: { __VERSION__: JSON.stringify(version), 'process.argv': '["--demo"]', 'process.env': '{}' },
  plugins: [
    {
      name: 'browser-parts',
      enforce: 'pre',
      resolveId(source: string, importer: string | undefined) {
        if (NODE.includes(source)) return shim('node.ts')
        if (source.startsWith('.') && importer) return SHIMS[resolve(dirname(importer), source)] ?? null
        return null
      },
    },
    react(),
    tailwindcss(),
    {
      name: 'data-files',
      generateBundle() {
        for (const name of DATA)
          this.emitFile({ type: 'asset', fileName: `data/${name}`, source: readFileSync(resolve(project, 'data', name)) })
      },
      configureServer(server) {
        server.middlewares.use('/data', (request, response, next) => {
          const name = request.url?.split('?')[0]?.slice(1) ?? ''
          if (!DATA.includes(name)) return next()
          response.setHeader('content-type', 'application/json').end(readFileSync(resolve(project, 'data', name)))
        })
      },
    },
    {
      name: 'classic-script',
      enforce: 'post',
      transformIndexHtml: {
        order: 'post',
        handler: (html: string, { bundle }) => {
          const app = bundle?.['app.js']
          const hash = createHash('sha256')
            .update(app?.type === 'chunk' ? app.code : '')
            .digest('hex')
            .slice(0, 8)
          if (!app) return html
          return html
            .replace(/\s*<script type="module"[^>]*><\/script>/, '')
            .replace('</body>', `  <script src="app.js?v=${hash}"></script>\n  </body>`)
        },
      },
    },
  ],
  build: {
    outDir: 'dist',
    emptyOutDir: true,
    target: 'es2024',
    assetsInlineLimit: 0,
    modulePreload: false,
    chunkSizeWarningLimit: 2000,
    rolldownOptions: {
      transform: { define: { 'import.meta': '{}' } },
      output: { format: 'iife', codeSplitting: false, entryFileNames: 'app.js', assetFileNames: 'fonts/[name][extname]' },
    },
  },
})
