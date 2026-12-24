declare const __VERSION__: string

const files = new Map<string, unknown>()

export async function loadFiles() {
  await Promise.all(
    ['places.json', 'states.json'].map(async (name) => {
      const response = await fetch(`data/${name}`)
      files.set(name, await response.json())
    }),
  )
}

export const dataFile = <T>(name: string) => files.get(name) as T

export const version = __VERSION__
