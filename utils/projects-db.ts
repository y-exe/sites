import type { D1Database } from './cloudflare.ts'
import { parseProjectRow, type Project, type ProjectFields } from './projects.ts'

const rowFields = (fields: ProjectFields) => [
  fields.slug,
  fields.title,
  fields.summary,
  fields.intro,
  fields.body,
  fields.readmeSource,
  fields.repo,
  fields.galleryMode,
  JSON.stringify(fields.images),
  JSON.stringify(fields.tags),
  fields.homepage,
  JSON.stringify(fields.links),
  fields.language,
  fields.license,
  fields.updatedLabel,
  fields.published ? 1 : 0,
]

export async function listProjects(db: D1Database, publishedOnly = false): Promise<Project[]> {
  const statement = db.prepare(
    `SELECT * FROM projects ${publishedOnly ? 'WHERE published=1 ' : ''}ORDER BY sort_order ASC, id ASC`,
  )
  const { results } = await statement.all<Record<string, unknown>>()
  return results.map(parseProjectRow)
}

export async function getProjectById(db: D1Database, id: number): Promise<Project | null> {
  const row = await db.prepare('SELECT * FROM projects WHERE id=?').bind(id).first<Record<string, unknown>>()
  return row ? parseProjectRow(row) : null
}

export async function getProjectBySlug(db: D1Database, slug: string, publishedOnly = true): Promise<Project | null> {
  const statement = db
    .prepare(`SELECT * FROM projects WHERE slug=?${publishedOnly ? ' AND published=1' : ''}`)
    .bind(slug)
  const row = await statement.first<Record<string, unknown>>()
  return row ? parseProjectRow(row) : null
}

export async function slugExists(db: D1Database, slug: string, excludeId?: number): Promise<boolean> {
  const statement = excludeId
    ? db.prepare('SELECT id FROM projects WHERE slug=? AND id<>?').bind(slug, excludeId)
    : db.prepare('SELECT id FROM projects WHERE slug=?').bind(slug)
  return Boolean(await statement.first<{ id: number }>())
}

export async function createProject(db: D1Database, fields: ProjectFields): Promise<Project> {
  const next = await db
    .prepare('SELECT COALESCE(MAX(sort_order), -1) + 1 AS next FROM projects')
    .first<{ next: number }>()
  const values = rowFields(fields)
  const result = await db
    .prepare(
      `INSERT INTO projects (slug,title,summary,intro,body,readme_source,repo,gallery_mode,images,tags,homepage,links,language,license,updated_label,published,sort_order)
       VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
    )
    .bind(...values, next?.next ?? 0)
    .run()
  const created = result.meta?.last_row_id
    ? await getProjectById(db, result.meta.last_row_id)
    : await getProjectBySlug(db, fields.slug, false)
  if (!created) throw new Error('Failed to read created project')
  return created
}

export async function updateProject(db: D1Database, id: number, fields: ProjectFields): Promise<Project | null> {
  const values = rowFields(fields)
  const result = await db
    .prepare(
      `UPDATE projects SET slug=?,title=?,summary=?,intro=?,body=?,readme_source=?,repo=?,gallery_mode=?,images=?,tags=?,homepage=?,links=?,language=?,license=?,updated_label=?,published=?,updated_at=datetime('now') WHERE id=?`,
    )
    .bind(...values, id)
    .run()
  if (!result.meta?.changes) return null
  return getProjectById(db, id)
}

export async function deleteProject(db: D1Database, id: number): Promise<boolean> {
  const result = await db.prepare('DELETE FROM projects WHERE id=?').bind(id).run()
  return Boolean(result.meta?.changes)
}

export async function reorderProjects(db: D1Database, ids: number[]): Promise<void> {
  if (!ids.length) return
  await db.batch(ids.map((id, index) => db.prepare('UPDATE projects SET sort_order=? WHERE id=?').bind(index, id)))
}
