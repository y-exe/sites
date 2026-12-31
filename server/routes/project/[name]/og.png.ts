import sharp from 'sharp'

const escapeXml = (value: string) => value.replace(/[<>&'"]/g, char => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', "'": '&apos;', '"': '&quot;' })[char]!)

// Prerendered at build time into a static PNG (listed in nitro prerender routes).
// ASCII-only text (repo name / language / stars) keeps it independent of the
// build machine's Japanese fonts.
export default defineEventHandler(async (event) => {
  const name = getRouterParam(event, 'name')
  const token = useRuntimeConfig(event).githubToken
  if (!repoNameIsValid(name)) throw createError({ statusCode: 404, statusMessage: 'Not found' })
  if (!token) throw createError({ statusCode: 503, statusMessage: 'OG image temporarily unavailable' })

  let repo: { name: string; language: string | null; stargazers_count: number; private: boolean }
  try {
    const response = await fetch(`https://api.github.com/repos/y-exe/${name}`, {
      signal: AbortSignal.timeout(10_000),
      headers: {
        Accept: 'application/vnd.github+json',
        Authorization: `Bearer ${token}`,
        'X-GitHub-Api-Version': '2022-11-28',
        'User-Agent': 'yexe-net'
      }
    })
    if (!response.ok) throw createError({ statusCode: response.status === 404 ? 404 : 503, statusMessage: 'Repository unavailable.' })
    repo = await response.json()
  } catch (error) {
    if (error && typeof error === 'object' && 'statusCode' in error) throw error
    throw createError({ statusCode: 503, statusMessage: 'OG image temporarily unavailable' })
  }
  if (repo.private !== false) throw createError({ statusCode: 404, statusMessage: 'Not found' })

  const language = repo.language || 'Code'
  const stars = repo.stargazers_count > 0 ? ` · ★ ${repo.stargazers_count}` : ''
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="#0b1120"/>
      <stop offset="1" stop-color="#2e1065"/>
    </linearGradient>
  </defs>
  <rect width="1200" height="630" fill="url(#bg)"/>
  <rect x="24" y="24" width="1152" height="582" rx="28" fill="none" stroke="#a855f7" stroke-opacity="0.45" stroke-width="2"/>
  <text x="64" y="124" font-family="Arial, 'Segoe UI', sans-serif" font-size="34" fill="#94a3b8">yexe.net — y_exe Portfolio</text>
  <text x="64" y="330" font-family="Arial, 'Segoe UI', sans-serif" font-size="72" font-weight="bold" fill="#f8fafc">${escapeXml(repo.name)}</text>
  <text x="64" y="544" font-family="Arial, 'Segoe UI', sans-serif" font-size="40" fill="#c084fc">${escapeXml(language)}${stars}</text>
</svg>`

  const png = await sharp(Buffer.from(svg)).png().toBuffer()
  setHeader(event, 'Content-Type', 'image/png')
  setHeader(event, 'Cache-Control', 'public, max-age=86400')
  return png
})
