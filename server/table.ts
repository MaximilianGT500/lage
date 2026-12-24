export type Line = Record<string, string>

const clean = (value: string) => value.trim().replace(/^"(.*)"$/, '$1')

export function readTable(body: string, separator: '\t' | ',', keep: (cells: string[]) => boolean = () => true): Line[] {
  const lines = body.replace(/^\uFEFF/, '').split(/\r?\n/)
  const head = (lines.shift() ?? '').split(separator).map(clean)
  return lines.flatMap((line) => {
    if (!line) return []
    const cells = line.split(separator)
    return keep(cells) ? [Object.fromEntries(head.map((name, index) => [name, clean(cells[index] ?? '')]))] : []
  })
}

export const numeric = (value: string | undefined) => {
  if (value === undefined || value === '' || value === 'NA') return null
  const number = Number(value)
  return Number.isFinite(number) ? number : null
}
