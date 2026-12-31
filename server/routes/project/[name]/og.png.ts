import sharp from 'sharp'
import { fetchProjects } from '../../../utils/projects-source'

const slugIsValid = (name: string | undefined): name is string =>
  Boolean(name && name.length <= 100 && name !== '.' && name !== '..' && /^[A-Za-z0-9_.-]+$/.test(name))

const escapeXml = (value: string) =>
  value.replace(
    /[<>&'"]/g,
    (char) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', "'": '&apos;', '"': '&quot;' })[char] ?? char,
  )

// Prerendered at build time into a static PNG (listed in nitro prerender routes).
// ASCII-only text keeps it independent of the build machine's Japanese fonts.
export default defineEventHandler(async (event) => {
  const name = getRouterParam(event, 'name')
  if (!slugIsValid(name)) throw createError({ statusCode: 404, statusMessage: 'Not found' })
  const projects = await fetchProjects()
  const project = projects.find((item) => item.slug === name)
  if (!project) throw createError({ statusCode: 404, statusMessage: 'Not found' })

  let language = project.language || 'Code'
  let stars = ''
  const token = useRuntimeConfig(event).githubToken
  if (project.repo && token) {
    try {
      const response = await fetch(`https://api.github.com/repos/y-exe/${project.repo}`, {
        signal: AbortSignal.timeout(10_000),
        headers: {
          Accept: 'application/vnd.github+json',
          Authorization: `Bearer ${token}`,
          'X-GitHub-Api-Version': '2022-11-28',
          'User-Agent': 'yexe-net',
        },
      })
      if (response.ok) {
        const repo = (await response.json()) as {
          private?: boolean
          language?: string | null
          stargazers_count?: number
        }
        if (repo.private === false) {
          if (!project.language && repo.language) language = repo.language
          if ((repo.stargazers_count || 0) > 0) stars = ` · ★ ${repo.stargazers_count}`
        }
      }
    } catch {
      // GitHub に届かなくても保存済み情報で OG 画像を生成する
    }
  }

  const heading = /^[\x20-\x7e]+$/.test(project.title) ? project.title : project.slug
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
  <text x="64" y="330" font-family="Arial, 'Segoe UI', sans-serif" font-size="72" font-weight="bold" fill="#f8fafc">${escapeXml(heading)}</text>
  <text x="64" y="544" font-family="Arial, 'Segoe UI', sans-serif" font-size="40" fill="#c084fc">${escapeXml(language)}${stars}</text>
</svg>`

  const png = await sharp(Buffer.from(svg)).png().toBuffer()
  setHeader(event, 'Content-Type', 'image/png')
  setHeader(event, 'Cache-Control', 'public, max-age=86400')
  return png
})
