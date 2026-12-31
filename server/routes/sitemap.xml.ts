import { fetchProjects } from '../utils/projects-source'

const SITE = 'https://yexe.net'

interface SitemapEntry {
  loc: string
  changefreq: string
  priority: string
  lastmod?: string
}

// Prerendered at build time (nitro.prerender.routes). URLs have no trailing
// slash — the server 308-redirects slashed variants, and sitemaps must list
// URLs that return 200 directly.
export default defineEventHandler(async (event) => {
  const entries: SitemapEntry[] = [
    { loc: `${SITE}/`, changefreq: 'weekly', priority: '1.0' },
    { loc: `${SITE}/project`, changefreq: 'weekly', priority: '0.9' },
    { loc: `${SITE}/about`, changefreq: 'monthly', priority: '0.7' },
  ]

  for (const project of await fetchProjects()) {
    const lastmod = project.updatedLabel || project.updatedAt.slice(0, 10)
    entries.push({
      loc: `${SITE}/project/${project.slug}`,
      changefreq: 'monthly',
      priority: '0.6',
      ...(lastmod ? { lastmod } : {}),
    })
  }

  const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${entries.map((entry) => `  <url><loc>${entry.loc}</loc>${entry.lastmod ? `<lastmod>${entry.lastmod}</lastmod>` : ''}<changefreq>${entry.changefreq}</changefreq><priority>${entry.priority}</priority></url>`).join('\n')}\n</urlset>\n`
  setHeader(event, 'Content-Type', 'application/xml; charset=utf-8')
  return xml
})
