export const existsSync = () => false

export const readFile = async () => ''

export const getConnInfo = () => ({ remote: { address: '127.0.0.1' } })

export const serveStatic = () => () => undefined

export function createHash() {
  let size = 0
  const hash = {
    update(text: string) {
      size += text.length
      return hash
    },
    digest: () => size.toString(36),
  }
  return hash
}

export class Resolver {
  setServers() {}
  resolve4 = async () => ['192.0.2.1']
  resolveNs = async () => ['ns.example']
}
