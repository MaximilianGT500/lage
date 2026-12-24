import { readdir, readFile } from 'node:fs/promises'
import { join, relative } from 'node:path'

const rules = [
  ['Farbe ohne Token', /(?<![\w&/#])#(?:[0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})\b(?!;)|\b(?:rgb|hsl|oklch|oklab)a?\(\s*[\d.][^)]*\)?/i],
  [
    'Tailwind-Standardfarbe ohne Wirkung',
    /\b(?:bg|text|border|ring|fill|stroke|from|to|via|divide|outline)-(?:slate|gray|zinc|neutral|stone|red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose)-\d{2,3}\b/,
  ],
  ['Schriftgröße ohne Token', /\btext-(?:\[\d[^\]]*\]|[4-9]xl\b)/],
  ['Zu fette oder zu dünne Schrift', /\bfont-(?:bold|extrabold|black|light|extralight|thin)\b/],
  ['Großbuchstaben oder Sperrung', /\buppercase\b|\btracking-(?:wide|wider|widest)\b/],
  ['Schatten ohne Token', /\b(?:drop-)?shadow-(?:2xs|xs|sm|md|lg|xl|2xl)\b/],
  ['Farbverlauf', /\bbg-(?:gradient|linear|radial|conic)\b/],
  ['Radius außerhalb der Stufen', /\brounded(?:-[trblse]{1,2})?-(?:2xl|3xl|4xl)\b/],
  ['Browser-Dialog statt confirm()', /\bwindow\.(?:confirm|alert|prompt)\(|(?<![\w.])alert\(/],
  ['Kommentar im Code', /^\s*(?:\/\/|\/\*|\{\/\*)/],
]

async function files(folder) {
  const entries = await readdir(folder, { withFileTypes: true })
  const lists = await Promise.all(
    entries.map((entry) => {
      const path = join(folder, entry.name)
      if (entry.isDirectory()) return entry.name === 'node_modules' ? [] : files(path)
      return /\.(?:[jt]sx?|vue|svelte|html|css)$/.test(entry.name) ? [path] : []
    }),
  )
  return lists.flat()
}

export async function scan(folder, tokens) {
  const findings = []
  const list = (await files(folder)).filter((path) => relative('.', path) !== relative('.', tokens))
  for (const path of list) {
    const lines = (await readFile(path, 'utf8')).split('\n')
    lines.forEach((line, index) => {
      for (const [rule, pattern] of rules) {
        const match = pattern.exec(line)
        if (match) findings.push({ level: 'fehler', rule, where: `${relative('.', path)}:${index + 1}`, detail: match[0].trim() })
      }
    })
  }
  return { count: list.length, findings }
}
