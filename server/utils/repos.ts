export interface RepoSummary {
  name: string
  description: string | null
  language: string | null
  homepage: string | null
  stargazers_count: number
  pushed_at: string
}

export const repoNameIsValid = (name: string | undefined | null) =>
  Boolean(name && name.length <= 100 && name !== '.' && name !== '..' && /^[A-Za-z0-9_.-]+$/.test(name))

// Shared by sitemap.xml / og.png prerendering. Returns [] when the token is
// missing or GitHub is unreachable, so static builds never fail because of it.
export async function fetchPublicRepos(token: string | undefined, fetcher: typeof fetch = globalThis.fetch): Promise<RepoSummary[]> {
  if (!token) return []
  try {
    const response = await fetcher('https://api.github.com/users/y-exe/repos?sort=pushed&per_page=9', {
      signal: AbortSignal.timeout(10_000),
      headers: {
        Accept: 'application/vnd.github+json',
        Authorization: `Bearer ${token}`,
        'X-GitHub-Api-Version': '2022-11-28',
        'User-Agent': 'yexe-net'
      }
    })
    if (!response.ok) return []
    const repos = (await response.json()) as (RepoSummary & { fork: boolean; private: boolean })[]
    return repos.filter(repo => !repo.fork && !repo.private)
  } catch {
    return []
  }
}
