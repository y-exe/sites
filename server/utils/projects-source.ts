import type { Project } from '../../utils/projects'
import seedProjects from '../data/projects-seed'

const feedUrl = () => process.env.PROJECTS_FEED_URL || 'https://yexe.net/api/projects'
let cache: { projects: Project[]; expires: number } | null = null

export async function fetchProjects(options: { force?: boolean } = {}): Promise<Project[]> {
  if (!options.force && cache && cache.expires > Date.now()) return cache.projects
  try {
    const response = await fetch(feedUrl(), {
      headers: { Accept: 'application/json', 'User-Agent': 'yexe-build' },
      signal: AbortSignal.timeout(5000),
    })
    if (response.ok) {
      const data = await response.json()
      if (Array.isArray(data)) {
        const projects = data.filter((item): item is Project =>
          Boolean(item && typeof item === 'object' && typeof item.slug === 'string'),
        )
        cache = { projects, expires: Date.now() + 60_000 }
        return projects
      }
    }
  } catch {
    // ビルド時に本番APIへ届かない場合は同梱シードで続行する
  }
  return seedProjects
}
