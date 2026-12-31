export type ReadmeSource = 'github' | 'manual' | 'none'
export type GalleryMode = 'custom' | 'github'

export interface Project {
  id: number
  slug: string
  title: string
  summary: string
  intro: string
  body: string
  readmeSource: ReadmeSource
  repo: string
  galleryMode: GalleryMode
  images: string[]
  tags: string[]
  homepage: string
  links: string[]
  language: string
  license: string
  updatedLabel: string
  published: boolean
  sortOrder: number
  createdAt: string
  updatedAt: string
}

export type ProjectFields = Omit<Project, 'id' | 'sortOrder' | 'createdAt' | 'updatedAt'>

export const readmeSources: readonly ReadmeSource[] = ['github', 'manual', 'none']
export const galleryModes: readonly GalleryMode[] = ['custom', 'github']

export const slugIsValid = (value: unknown): value is string =>
  typeof value === 'string' &&
  value.length > 0 &&
  value.length <= 100 &&
  value !== '.' &&
  value !== '..' &&
  /^[A-Za-z0-9_.-]+$/.test(value)

const repoNameIsValid = (value: unknown): value is string =>
  typeof value === 'string' &&
  value.length > 0 &&
  value.length <= 100 &&
  value !== '.' &&
  value !== '..' &&
  /^[A-Za-z0-9_.-]+$/.test(value)

const hasControlChars = (value: string) =>
  [...value].some((char) => {
    const code = char.charCodeAt(0)
    return code < 0x20 || code === 0x7f || /\s/.test(char)
  })

const safeImageUrl = (value: string) => {
  if (!value || value.length > 1000 || hasControlChars(value)) return false
  if (value.startsWith('/')) {
    return !value.startsWith('//') && value.length > 1 && !value.includes('\\') && !value.split('/').includes('..')
  }
  try {
    const url = new URL(value)
    return (url.protocol === 'https:' || url.protocol === 'http:') && !url.username && !url.password
  } catch {
    return false
  }
}

export const normalizeHttpUrl = (raw: unknown): string | null => {
  if (typeof raw !== 'string') return null
  const value = raw.trim()
  if (!value) return ''
  if (value.length > 1000 || hasControlChars(value)) return null
  const candidate = /^[A-Za-z][A-Za-z0-9+.-]*:/.test(value) ? value : `https://${value}`
  try {
    const url = new URL(candidate)
    if ((url.protocol !== 'https:' && url.protocol !== 'http:') || url.username || url.password || !url.hostname)
      return null
    return url.href
  } catch {
    return null
  }
}

export type ValidationResult = { ok: true; value: ProjectFields } | { ok: false; error: string }

export function validateProjectInput(raw: unknown): ValidationResult {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return { ok: false, error: '入力が不正です。' }
  const input = raw as Record<string, unknown>
  const stringField = (key: string, max: number): string | null => {
    const value = input[key] ?? ''
    if (typeof value !== 'string') return null
    const trimmed = key === 'body' ? value : value.trim()
    return trimmed.length <= max ? trimmed : null
  }
  const slug = typeof input.slug === 'string' ? input.slug.trim() : ''
  if (!slugIsValid(slug)) return { ok: false, error: 'スラッグは英数字・._- の1〜100文字で入力してください。' }
  const title = typeof input.title === 'string' ? input.title.trim() : ''
  if (!title || title.length > 120) return { ok: false, error: 'タイトルは1〜120文字で入力してください。' }
  const summary = stringField('summary', 1000)
  if (summary === null) return { ok: false, error: '要約は1000文字以内で入力してください。' }
  const intro = stringField('intro', 20000)
  if (intro === null) return { ok: false, error: '紹介文は20000文字以内で入力してください。' }
  const body = typeof input.body === 'string' ? input.body : ''
  if (body.length > 200000) return { ok: false, error: '本文は200000文字以内で入力してください。' }
  const readmeSource = (input.readmeSource ?? 'none') as ReadmeSource
  if (!readmeSources.includes(readmeSource)) return { ok: false, error: 'READMEの取得方法が不正です。' }
  const repo = typeof input.repo === 'string' ? input.repo.trim() : ''
  if (repo && !repoNameIsValid(repo)) return { ok: false, error: 'GitHubリポジトリ名が不正です。' }
  const galleryMode = (input.galleryMode ?? 'custom') as GalleryMode
  if (!galleryModes.includes(galleryMode)) return { ok: false, error: '画像の取得方法が不正です。' }

  const rawImages = input.images ?? []
  if (!Array.isArray(rawImages)) return { ok: false, error: '画像の一覧が不正です。' }
  const images: string[] = []
  for (const item of rawImages) {
    if (typeof item !== 'string') return { ok: false, error: '画像のURLが不正です。' }
    const value = item.trim()
    if (!value) continue
    if (!safeImageUrl(value)) return { ok: false, error: '画像のURLが不正です。' }
    if (!images.includes(value)) images.push(value)
  }
  if (images.length > 30) return { ok: false, error: '画像は30枚までです。' }

  const rawTags = input.tags ?? []
  if (!Array.isArray(rawTags)) return { ok: false, error: 'タグの一覧が不正です。' }
  const tags: string[] = []
  for (const item of rawTags) {
    if (typeof item !== 'string') return { ok: false, error: 'タグが不正です。' }
    const tag = item.trim().replace(/^#+/, '').toLowerCase()
    if (!tag) continue
    if (tag.length > 30 || hasControlChars(tag)) return { ok: false, error: 'タグは30文字以内で入力してください。' }
    if (!tags.includes(tag)) tags.push(tag)
  }
  if (tags.length > 20) return { ok: false, error: 'タグは20個までです。' }

  const homepage = normalizeHttpUrl(input.homepage ?? '')
  if (homepage === null) return { ok: false, error: '関連サイトのURLが不正です。' }

  const rawLinks = input.links ?? []
  if (!Array.isArray(rawLinks)) return { ok: false, error: '追加リンクの一覧が不正です。' }
  const links: string[] = []
  for (const item of rawLinks) {
    if (typeof item !== 'string') return { ok: false, error: '追加リンクのURLが不正です。' }
    const value = normalizeHttpUrl(item)
    if (value === null) return { ok: false, error: '追加リンクのURLが不正です。' }
    if (value && !links.includes(value)) links.push(value)
  }
  if (links.length > 20) return { ok: false, error: '追加リンクは20本までです。' }

  const language = stringField('language', 60)
  if (language === null) return { ok: false, error: '言語は60文字以内で入力してください。' }
  const license = stringField('license', 60)
  if (license === null) return { ok: false, error: 'ライセンスは60文字以内で入力してください。' }
  const updatedLabel = typeof input.updatedLabel === 'string' ? input.updatedLabel.trim() : ''
  if (updatedLabel && (!/^\d{4}-\d{2}-\d{2}$/.test(updatedLabel) || Number.isNaN(Date.parse(updatedLabel))))
    return { ok: false, error: '更新日はYYYY-MM-DD形式で入力してください。' }
  const published = input.published === undefined ? true : input.published
  if (typeof published !== 'boolean') return { ok: false, error: '公開状態が不正です。' }

  return {
    ok: true,
    value: {
      slug,
      title,
      summary,
      intro,
      body,
      readmeSource,
      repo,
      galleryMode,
      images,
      tags,
      homepage,
      links,
      language,
      license,
      updatedLabel,
      published,
    },
  }
}

const parseStringList = (value: unknown): string[] => {
  if (Array.isArray(value)) return value.filter((item): item is string => typeof item === 'string')
  if (typeof value === 'string') {
    try {
      const parsed = JSON.parse(value)
      if (Array.isArray(parsed)) return parsed.filter((item): item is string => typeof item === 'string')
    } catch {
      return []
    }
  }
  return []
}

export function parseProjectRow(row: Record<string, unknown>): Project {
  return {
    id: Number(row.id),
    slug: String(row.slug ?? ''),
    title: String(row.title ?? ''),
    summary: String(row.summary ?? ''),
    intro: String(row.intro ?? ''),
    body: String(row.body ?? ''),
    readmeSource: readmeSources.includes(row.readme_source as ReadmeSource)
      ? (row.readme_source as ReadmeSource)
      : 'none',
    repo: String(row.repo ?? ''),
    galleryMode: galleryModes.includes(row.gallery_mode as GalleryMode) ? (row.gallery_mode as GalleryMode) : 'custom',
    images: parseStringList(row.images),
    tags: parseStringList(row.tags),
    homepage: String(row.homepage ?? ''),
    links: parseStringList(row.links),
    language: String(row.language ?? ''),
    license: String(row.license ?? ''),
    updatedLabel: String(row.updated_label ?? ''),
    published: row.published === 1 || row.published === true || row.published === '1',
    sortOrder: Number(row.sort_order ?? 0),
    createdAt: String(row.created_at ?? ''),
    updatedAt: String(row.updated_at ?? ''),
  }
}
