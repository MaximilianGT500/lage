export const currentPath = () => location.pathname.replace(/(.)\/+$/, '$1') + location.search

export const addressOf = (path: string) => path
