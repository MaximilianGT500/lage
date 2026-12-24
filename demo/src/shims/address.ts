const HOME = 'uebersicht'

export function currentPath() {
  const name = decodeURI(location.hash.slice(1)).replace(/^\/+/, '')
  return name === HOME ? '/' : `/${name}`
}

export const addressOf = (path: string) => `#${path.slice(1) || HOME}`
