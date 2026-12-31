import type { FunctionContext } from '../../utils/cloudflare'

interface Env {
  GITHUB_TOKEN?: string
}

const repoNameIsValid = (repo: string | null) =>
  Boolean(repo && repo.length <= 100 && repo !== '.' && repo !== '..' && /^[A-Za-z0-9_.-]+$/.test(repo))

const upstreamFor = (resource: string, repo: string | null) => {
  if (resource === 'repos') return 'https://api.github.com/users/y-exe/repos?sort=updated&per_page=9'
  if (resource === 'profile') return 'https://api.github.com/users/y-exe'
  if (resource === 'events') return 'https://api.github.com/users/y-exe/events/public?per_page=6'
  if (resource === 'repo' && repoNameIsValid(repo)) return `https://api.github.com/repos/y-exe/${repo}`
  if (resource === 'readme' && repoNameIsValid(repo)) return `https://api.github.com/repos/y-exe/${repo}/readme`
  if (resource === 'commit-activity' && repoNameIsValid(repo))
    return `https://api.github.com/repos/y-exe/${repo}/stats/commit_activity`
  return null
}

const ttlFor = (resource: string) =>
  ({
    profile: 900,
    events: 900,
    repos: 1800,
    repo: 900,
    'commit-activity': 21600,
    readme: 86400,
  })[resource] || 900

export const onRequestGet = async (context: FunctionContext<Env>) => {
  if (!context.env.GITHUB_TOKEN) {
    return Response.json({ message: 'GitHub API token is not configured.' }, { status: 503 })
  }

  const requestUrl = new URL(context.request.url)
  const resource = requestUrl.searchParams.get('resource') || ''
  const repo = requestUrl.searchParams.get('repo')
  const upstreamUrl = upstreamFor(resource, repo)
  if (!upstreamUrl) return Response.json({ message: 'Unknown GitHub resource.' }, { status: 400 })

  const cache = typeof caches !== 'undefined' ? caches.default : undefined
  const cached = cache ? await cache.match(context.request) : undefined
  if (cached) return cached

  const headers = {
    Accept: 'application/vnd.github+json',
    Authorization: `Bearer ${context.env.GITHUB_TOKEN}`,
    'X-GitHub-Api-Version': '2022-11-28',
    'User-Agent': 'yexe-net',
  }
  const cacheable = (response: Response) => {
    if (cache) context.waitUntil(cache.put(context.request, response.clone()))
    return response
  }

  if (resource === 'repo' || resource === 'readme' || resource === 'commit-activity') {
    const metadata = await fetch(`https://api.github.com/repos/y-exe/${repo}`, { headers })
    const data = metadata.ok ? await metadata.json().catch(() => null) : null
    if (!metadata.ok || !data || data.private !== false) {
      return Response.json({ message: 'Public repository not found.' }, { status: 404 })
    }
    if (resource === 'repo') {
      return cacheable(
        new Response(JSON.stringify(data), {
          headers: {
            'Content-Type': 'application/json; charset=utf-8',
            'Cache-Control': `public, max-age=${ttlFor(resource)}`,
          },
        }),
      )
    }
  }

  const upstream = await fetch(upstreamUrl, { headers })
  if (!upstream.ok) {
    return Response.json({ message: 'GitHub API request failed.' }, { status: upstream.status })
  }

  return cacheable(
    new Response(upstream.body, {
      headers: {
        'Content-Type': 'application/json; charset=utf-8',
        'Cache-Control': `public, max-age=${ttlFor(resource)}`,
      },
    }),
  )
}
