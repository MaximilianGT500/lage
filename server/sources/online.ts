import type { Platform, State } from '../../shared/types.ts'
import type { Source } from '../hub.ts'
import { loadJson, pool, UpstreamError } from '../http.ts'

const pages = [
  { id: 'cloudflare', name: 'Cloudflare', url: 'https://www.cloudflarestatus.com' },
  { id: 'github', name: 'GitHub', url: 'https://www.githubstatus.com' },
  { id: 'discord', name: 'Discord', url: 'https://discordstatus.com' },
  { id: 'openai', name: 'OpenAI, ChatGPT', url: 'https://status.openai.com' },
  { id: 'claude', name: 'Claude', url: 'https://status.claude.com' },
  { id: 'zoom', name: 'Zoom', url: 'https://www.zoomstatus.com' },
  { id: 'epic', name: 'Epic Games, Fortnite', url: 'https://status.epicgames.com' },
  { id: 'reddit', name: 'Reddit', url: 'https://www.redditstatus.com' },
  { id: 'dropbox', name: 'Dropbox', url: 'https://status.dropbox.com' },
]

const meanings: Record<string, { state: State; text: string }> = {
  none: { state: 'ok', text: 'Keine Störung' },
  minor: { state: 'notice', text: 'Kleinere Störung' },
  major: { state: 'problem', text: 'Größere Störung' },
  critical: { state: 'problem', text: 'Ausgefallen' },
  maintenance: { state: 'notice', text: 'Wartung' },
}

interface PageAnswer {
  status?: { indicator?: string }
}

export const readPlatform = (page: (typeof pages)[number], answer: PageAnswer | null): Platform => ({
  ...page,
  ...(meanings[answer?.status?.indicator ?? ''] ?? { state: 'unknown', text: 'Nicht abrufbar' }),
})

export const platforms: Source<Platform[]> = {
  id: 'platforms',
  name: 'Statusseiten der Anbieter',
  what: 'Störungen bei Cloudflare, GitHub, Discord und anderen',
  url: 'https://www.cloudflarestatus.com',
  license: 'Angaben der Anbieter',
  every: 5 * 60_000,
  async load() {
    const results = await pool(pages, 4, async (page) => readPlatform(page, await loadJson<PageAnswer>(`${page.url}/api/v2/status.json`)))
    if (results.every((result) => result.status === 'rejected')) throw new UpstreamError('Keine der Statusseiten antwortet')
    return results.map((result, index) => (result.status === 'fulfilled' ? result.value : readPlatform(pages[index]!, null)))
  },
}
