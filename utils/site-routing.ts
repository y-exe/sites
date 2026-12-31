import { contactDestinations, discordUserId, isPortfolioPath, projectPath } from './site-links.ts'

const repoNameIsValid = (name: string) =>
  name.length <= 100 && name !== '.' && name !== '..' && /^[A-Za-z0-9_.-]+$/.test(name)
export { repoNameIsValid }
const redirect = (_request: Request, destination: string, status = 302) =>
  new Response(null, {
    status,
    headers: { Location: destination, 'Cache-Control': status === 308 ? 'public, max-age=300' : 'no-store' },
  })

export type ProjectLookup = (slug: string) => Promise<{ homepage?: string | null } | null>

export function siteRouteResponse(request: Request): Response | null {
  if (request.method !== 'GET' && request.method !== 'HEAD') return null
  const url = new URL(request.url)
  const path = url.pathname.replace(/\/$/, '') || '/'
  if (path === '/discord/id')
    return new Response(request.method === 'HEAD' ? null : discordUserId, {
      headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'public, max-age=300' },
    })
  if (Object.hasOwn(contactDestinations, path)) return redirect(request, contactDestinations[path] ?? '')
  if (path.startsWith('/github/')) {
    const suffix = path.slice('/github/'.length)
    const safe = suffix.split('/').every((part) => {
      try {
        const decoded = decodeURIComponent(part)
        // biome-ignore lint/suspicious/noControlCharactersInRegex: 制御文字を含むパス部分を拒否するのが目的
        return decoded.length > 0 && decoded !== '.' && decoded !== '..' && !/[\\/\x00-\x1f\x7f]/.test(decoded)
      } catch {
        return false
      }
    })
    if (safe) {
      return redirect(request, `https://github.com/y-exe/${suffix}${url.search}${url.hash}`)
    }
  }
  if (path === '/' && url.searchParams.has('project')) {
    const name = url.searchParams.get('project') || ''
    if (repoNameIsValid(name)) {
      url.searchParams.delete('project')
      return redirect(request, `${projectPath(name)}${url.search}`, 308)
    }
  }
  if (path === '/projects') return redirect(request, `/project${url.search}`, 308)
  if (path !== '/' && isPortfolioPath(path) && url.pathname !== path)
    return redirect(request, `${path}${url.search}`, 308)
  return null
}

export async function projectWebsiteResponse(request: Request, findProject: ProjectLookup): Promise<Response | null> {
  const match = new URL(request.url).pathname.match(/^\/project\/([^/]+)\/website\/?$/)
  if (!match || !['GET', 'HEAD'].includes(request.method)) return null
  const name = match[1] ?? ''
  if (!repoNameIsValid(name)) return new Response('Not found', { status: 404 })
  let project: { homepage?: string | null } | null
  try {
    project = await findProject(name)
  } catch {
    return new Response('Project website temporarily unavailable', { status: 503 })
  }
  if (!project) return new Response('Not found', { status: 404 })
  const raw = typeof project.homepage === 'string' ? project.homepage.trim() : ''
  if (!raw) return new Response('Not found', { status: 404 })
  try {
    const target = new URL(/^https?:\/\//i.test(raw) ? raw : `https://${raw}`)
    if (!['http:', 'https:'].includes(target.protocol) || target.username || target.password)
      return new Response('Not found', { status: 404 })
    return redirect(request, target.href)
  } catch {
    return new Response('Not found', { status: 404 })
  }
}

// /project/<name> must return real 404s for unknown or invalid slugs instead of
// the SPA shell (soft 404). Published projects are served from their prerendered
// page (baked meta tags); anything else falls back to the /200 shell.
export async function projectPageResponse(
  request: Request,
  assets: { fetch(request: Request): Promise<Response> },
  findProject: ProjectLookup,
): Promise<Response | null> {
  if (!['GET', 'HEAD'].includes(request.method)) return null
  const url = new URL(request.url)
  const match = url.pathname.replace(/\/$/, '').match(/^\/project\/([^/]+)$/)
  if (!match) return null
  const name = match[1] ?? ''
  if (name === '_payload.json') return null // Nuxt payload file, not a project page.
  if (!repoNameIsValid(name)) return new Response('Not found', { status: 404 })

  let exists = false
  try {
    exists = Boolean(await findProject(name))
  } catch {
    exists = false
  }
  if (!exists) return new Response('Not found', { status: 404 })

  const page = await assets.fetch(new Request(new URL(`${url.pathname.replace(/\/$/, '')}/`, url), request))
  if (page.ok) return page
  return assets.fetch(new Request(new URL('/200', url), request))
}
