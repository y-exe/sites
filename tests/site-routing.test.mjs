import assert from 'node:assert/strict'
import { test } from 'node:test'
import { discordUserId, outboundPathFor, projectPath, sectionPath } from '../utils/site-links.ts'
import { siteRouteResponse, projectWebsiteResponse } from '../utils/site-routing.ts'
import { onRequest } from '../functions/_middleware.ts'

const request = (path) => new Request(`https://yexe.net${path}`)

test('contact and repository routes redirect only to configured destinations', () => {
  const cases = {
    '/github': 'https://github.com/y-exe',
    '/github/sites': 'https://github.com/y-exe/sites',
    '/github/sites/blob/main/nuxt.config.ts': 'https://github.com/y-exe/sites/blob/main/nuxt.config.ts',
    '/matrix': 'https://matrix.to/#/@yexe:matrix.org',
    '/discord': `https://discord.com/users/${discordUserId}`,
  }
  for (const [path, target] of Object.entries(cases)) {
    const response = siteRouteResponse(request(path))
    assert.equal(response.status, 302)
    assert.equal(response.headers.get('Location'), target)
  }
  assert.equal(siteRouteResponse(request('/github?url=https://evil.example')).headers.get('Location'), cases['/github'])
  assert.equal(siteRouteResponse(request('/constructor')), null)
  assert.equal(siteRouteResponse(request('/telegram')), null)
})

test('Discord ID is exactly the configured digits and is shared by the profile route', async () => {
  const response = siteRouteResponse(request('/discord/id'))
  assert.match(response.headers.get('Content-Type'), /^text\/plain/)
  assert.equal(await response.text(), discordUserId)
  assert.match(discordUserId, /^\d+$/)
  assert.equal(await siteRouteResponse(new Request('https://yexe.net/discord/id', { method: 'HEAD' })).text(), '')
})

test('legacy links and trailing slashes normalize to the new URLs', () => {
  for (const [before, after] of [
    ['/?project=sites', '/project/sites'],
    ['/?project=sites&source=share', '/project/sites?source=share'],
    ['/projects', '/project'],
    ['/project/', '/project'],
    ['/project/sites/', '/project/sites'],
    ['/about/', '/about'],
  ]) {
    const response = siteRouteResponse(request(before))
    assert.equal(response.status, 308)
    assert.equal(response.headers.get('Location'), after)
  }
})

test('portfolio URLs serve the app shell and gallery assets keep their own response', async () => {
  const fetched = []
  const pages = ['/project', '/about']
  const paths = [...pages, '/project/sites/1.png', '/project/sites/describe.txt', '/project/_payload.json']
  for (const path of paths) {
    const response = await onRequest({
      request: request(path),
      env: {
        ASSETS: {
          fetch: async (req) => {
            fetched.push(new URL(req.url).pathname)
            return new Response('shell')
          },
        },
      },
      next: async () => new Response('asset'),
    })
    assert.equal(await response.text(), pages.includes(path) ? 'shell' : 'asset')
    assert.ok(response.headers.get('Onion-Location').endsWith(path))
  }
  assert.deepEqual(fetched, ['/project/', '/about/'])
})

test('project pages 404 on invalid slugs or unknown projects, prerendered pages otherwise', async () => {
  const rows = { sites: { id: 1, slug: 'sites', title: 'sites', homepage: '', published: 1 } }
  const env = {
    DB: {
      prepare: () => ({
        bind: (slug) => ({
          first: async () => rows[slug] ?? null,
        }),
      }),
    },
    ASSETS: {
      fetch: async (req) =>
        new URL(req.url).pathname.endsWith('/') ? new Response('page') : new Response('missing', { status: 404 }),
    },
  }
  // 登録済み + public → prerender 済みページを返す
  const page = await onRequest({ request: request('/project/sites'), env, next: async () => new Response('shell') })
  assert.equal(await page.text(), 'page')
  // 存在しないプロジェクト → 404
  assert.equal(
    (await onRequest({ request: request('/project/nope'), env, next: async () => new Response('shell') })).status,
    404,
  )
  // 不正な slug → 404
  assert.equal(
    (await onRequest({ request: request('/project/..%2Fetc'), env, next: async () => new Response('shell') })).status,
    404,
  )
  // DB が設定されていない場合もシェルではなく 404
  assert.equal(
    (
      await onRequest({
        request: request('/project/sites'),
        env: { ASSETS: env.ASSETS },
        next: async () => new Response('shell'),
      })
    ).status,
    404,
  )
})

test('public project websites resolve from stored project metadata', async () => {
  const requested = []
  const response = await projectWebsiteResponse(request('/project/sites/website'), async (slug) => {
    requested.push(slug)
    return { homepage: 'https://example.com/site' }
  })
  assert.deepEqual(requested, ['sites'])
  assert.equal(response.headers.get('Location'), 'https://example.com/site')
  for (const data of [
    null,
    { homepage: '' },
    { homepage: 'https://user:secret@example.com' },
    { homepage: 'javascript:alert(1)' },
  ]) {
    assert.equal((await projectWebsiteResponse(request('/project/sites/website'), async () => data)).status, 404)
  }
  let called = false
  assert.equal(
    (
      await projectWebsiteResponse(request('/project/a%2Fb/website'), async () => {
        called = true
        return { homepage: 'https://example.com' }
      })
    ).status,
    404,
  )
  assert.equal(called, false)
})

test('link builders preserve repository paths and keep sharing relative to the current host', () => {
  assert.equal(projectPath('sites'), '/project/sites')
  assert.equal(new URL(projectPath('sites'), 'http://example.onion').href, 'http://example.onion/project/sites')
  assert.equal(sectionPath('#projects'), '/project')
  assert.equal(sectionPath('#about'), '/about')
  assert.equal(sectionPath('#top'), '/')
  assert.equal(outboundPathFor('https://github.com/y-exe/sites'), '/github/sites')
  assert.equal(outboundPathFor('https://github.com/y-exe/sites/blob/main/file.md'), '/github/sites/blob/main/file.md')
  assert.equal(
    outboundPathFor('https://github.com.evil.example/y-exe/sites'),
    'https://github.com.evil.example/y-exe/sites',
  )
})
