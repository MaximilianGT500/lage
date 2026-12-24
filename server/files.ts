import { readFileSync } from 'node:fs'

const read = <T>(path: string) => JSON.parse(readFileSync(new URL(`../${path}`, import.meta.url), 'utf8')) as T

export const dataFile = <T>(name: string) => read<T>(`data/${name}`)

export const version = read<{ version: string }>('package.json').version
