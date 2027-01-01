<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import type { GalleryMode, Project, ReadmeSource } from '~/utils/projects'

useHead({
  title: '管理画面 | yexe.net',
  meta: [{ name: 'robots', content: 'noindex, nofollow' }],
})

type Draft = {
  id: number | null
  slug: string
  title: string
  summary: string
  intro: string
  body: string
  readmeSource: ReadmeSource
  repo: string
  galleryMode: GalleryMode
  images: string[]
  tagsText: string
  homepage: string
  linksText: string
  language: string
  license: string
  updatedLabel: string
  published: boolean
}

const api = async <T>(path: string, init?: RequestInit): Promise<T> => {
  const response = await fetch(path, { credentials: 'same-origin', ...init })
  const data = (await response.json().catch(() => ({}))) as { error?: unknown }
  if (!response.ok) throw new Error(typeof data.error === 'string' ? data.error : 'リクエストに失敗しました。')
  return data as T
}
const jsonBody = (method: string, body: unknown): RequestInit => ({
  method,
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify(body),
})

const checking = ref(true)
const authenticated = ref(false)
const password = ref('')
const loginError = ref('')
const loginBusy = ref(false)
const projects = ref<Project[]>([])
const loading = ref(false)
const error = ref('')
const notice = ref('')
const draft = ref<Draft | null>(null)
const saving = ref(false)
const uploading = ref(false)
const imageUrlInput = ref('')

const emptyDraft = (): Draft => ({
  id: null,
  slug: '',
  title: '',
  summary: '',
  intro: '',
  body: '',
  readmeSource: 'github',
  repo: '',
  galleryMode: 'custom',
  images: [],
  tagsText: '',
  homepage: '',
  linksText: '',
  language: '',
  license: '',
  updatedLabel: '',
  published: true,
})

const toDraft = (project: Project): Draft => ({
  id: project.id,
  slug: project.slug,
  title: project.title,
  summary: project.summary,
  intro: project.intro,
  body: project.body,
  readmeSource: project.readmeSource,
  repo: project.repo,
  galleryMode: project.galleryMode,
  images: [...project.images],
  tagsText: project.tags.join(', '),
  homepage: project.homepage,
  linksText: project.links.join('\n'),
  language: project.language,
  license: project.license,
  updatedLabel: project.updatedLabel,
  published: project.published,
})

const toInput = (value: {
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
}) => ({
  ...value,
  slug: value.slug.trim(),
  title: value.title.trim(),
  repo: value.repo.trim(),
  homepage: value.homepage.trim(),
  language: value.language.trim(),
  license: value.license.trim(),
  updatedLabel: value.updatedLabel.trim(),
})

const draftToInput = (value: Draft) =>
  toInput({
    slug: value.slug,
    title: value.title,
    summary: value.summary,
    intro: value.intro,
    body: value.body,
    readmeSource: value.readmeSource,
    repo: value.repo,
    galleryMode: value.galleryMode,
    images: value.images,
    tags: value.tagsText
      .split(/[,\n]/)
      .map((tag) => tag.trim())
      .filter(Boolean),
    homepage: value.homepage,
    links: value.linksText
      .split('\n')
      .map((link) => link.trim())
      .filter(Boolean),
    language: value.language,
    license: value.license,
    updatedLabel: value.updatedLabel,
    published: value.published,
  })

const projectToInput = (project: Project, overrides: { published?: boolean } = {}) =>
  toInput({ ...project, published: overrides.published ?? project.published })

const bodyPreview = computed(() => draft.value?.body || '')

const loadProjects = async () => {
  loading.value = true
  try {
    projects.value = await api<Project[]>('/api/admin/projects')
  } catch (cause) {
    error.value = cause instanceof Error ? cause.message : '読み込みに失敗しました。'
  } finally {
    loading.value = false
  }
}

const checkSession = async () => {
  try {
    const session = await api<{ authenticated: boolean }>('/api/admin/session')
    authenticated.value = Boolean(session.authenticated)
    if (authenticated.value) await loadProjects()
  } catch {
    authenticated.value = false
  } finally {
    checking.value = false
  }
}

const login = async () => {
  if (loginBusy.value) return
  loginBusy.value = true
  loginError.value = ''
  try {
    await api('/api/admin/login', jsonBody('POST', { password: password.value }))
    password.value = ''
    authenticated.value = true
    await loadProjects()
  } catch (cause) {
    loginError.value = cause instanceof Error ? cause.message : 'ログインに失敗しました。'
  } finally {
    loginBusy.value = false
  }
}

const logout = async () => {
  await api('/api/admin/logout', { method: 'POST' }).catch(() => {})
  authenticated.value = false
  projects.value = []
  draft.value = null
  notice.value = ''
  error.value = ''
}

const startCreate = () => {
  error.value = ''
  notice.value = ''
  draft.value = emptyDraft()
}

const startEdit = (project: Project) => {
  error.value = ''
  notice.value = ''
  draft.value = toDraft(project)
}

const cancelEdit = () => {
  draft.value = null
  error.value = ''
}

const saveDraft = async () => {
  if (!draft.value || saving.value) return
  saving.value = true
  error.value = ''
  notice.value = ''
  try {
    const input = draftToInput(draft.value)
    if (draft.value.id) {
      await api<Project>(`/api/admin/projects/${draft.value.id}`, jsonBody('PUT', input))
    } else {
      await api<Project>('/api/admin/projects', jsonBody('POST', input))
    }
    draft.value = null
    await loadProjects()
    notice.value = '保存しました。公開ページは再ビルド後に反映されます（通常1〜2分）。'
  } catch (cause) {
    error.value = cause instanceof Error ? cause.message : '保存に失敗しました。'
  } finally {
    saving.value = false
  }
}

const togglePublished = async (project: Project) => {
  error.value = ''
  notice.value = ''
  try {
    const updated = await api<Project>(
      `/api/admin/projects/${project.id}`,
      jsonBody('PUT', projectToInput(project, { published: !project.published })),
    )
    const index = projects.value.findIndex((item) => item.id === project.id)
    if (index >= 0) projects.value[index] = updated
    notice.value = updated.published ? '公開に切り替えました。' : '非公開に切り替えました。'
  } catch (cause) {
    error.value = cause instanceof Error ? cause.message : '更新に失敗しました。'
  }
}

const removeProject = async (project: Project) => {
  if (!window.confirm(`「${project.title}」を削除しますか？`)) return
  error.value = ''
  notice.value = ''
  try {
    await api(`/api/admin/projects/${project.id}`, { method: 'DELETE' })
    projects.value = projects.value.filter((item) => item.id !== project.id)
    if (draft.value?.id === project.id) draft.value = null
    notice.value = '削除しました。'
  } catch (cause) {
    error.value = cause instanceof Error ? cause.message : '削除に失敗しました。'
  }
}

const moveProject = async (index: number, direction: number) => {
  const target = index + direction
  if (target < 0 || target >= projects.value.length) return
  const next = [...projects.value]
  const [item] = next.splice(index, 1)
  if (!item) return
  next.splice(target, 0, item)
  projects.value = next
  error.value = ''
  notice.value = ''
  try {
    await api('/api/admin/reorder', jsonBody('POST', { ids: next.map((project) => project.id) }))
    notice.value = '並び順を保存しました。'
  } catch (cause) {
    error.value = cause instanceof Error ? cause.message : '並び替えに失敗しました。'
    await loadProjects()
  }
}

const uploadImages = async (event: Event) => {
  const input = event.target as HTMLInputElement
  const files = [...(input.files || [])]
  input.value = ''
  if (!draft.value || !files.length) return
  uploading.value = true
  error.value = ''
  try {
    for (const file of files) {
      const form = new FormData()
      form.append('file', file)
      const uploaded = await api<{ url: string }>('/api/admin/upload', { method: 'POST', body: form })
      draft.value.images.push(uploaded.url)
    }
  } catch (cause) {
    error.value = cause instanceof Error ? cause.message : 'アップロードに失敗しました。'
  } finally {
    uploading.value = false
  }
}

const addImageUrl = () => {
  const url = imageUrlInput.value.trim()
  if (!draft.value || !url) return
  draft.value.images.push(url)
  imageUrlInput.value = ''
}

const removeImage = (index: number) => {
  draft.value?.images.splice(index, 1)
}

const moveImage = (index: number, direction: number) => {
  if (!draft.value) return
  const target = index + direction
  if (target < 0 || target >= draft.value.images.length) return
  const [item] = draft.value.images.splice(index, 1)
  if (item) draft.value.images.splice(target, 0, item)
}

const thumbnailFor = (project: Project) => {
  if (project.galleryMode === 'custom' && project.images[0]) return project.images[0]
  if (project.repo) return `https://opengraph.githubassets.com/1/y-exe/${encodeURIComponent(project.repo)}`
  return '/notfrond.png'
}

onMounted(() => {
  void checkSession()
})
</script>

<template>
  <div class="admin-root">
    <div class="admin-shell">
      <p v-if="checking" class="admin-muted">確認中...</p>

      <div v-else-if="!authenticated" class="admin-login">
        <h1>yexe.net 管理画面</h1>
        <p class="admin-muted">管理者パスワードを入力してください。</p>
        <form @submit.prevent="login">
          <label class="admin-label" for="admin-password">パスワード</label>
          <input id="admin-password" v-model="password" class="admin-input" type="password" autocomplete="current-password" required />
          <p v-if="loginError" class="admin-error" role="alert">{{ loginError }}</p>
          <button class="admin-button admin-button-primary" type="submit" :disabled="loginBusy">{{ loginBusy ? 'ログイン中...' : 'ログイン' }}</button>
        </form>
      </div>

      <template v-else>
        <header class="admin-header">
          <div>
            <h1>プロジェクト管理</h1>
            <p class="admin-muted">保存すると Pages の再ビルドをキックします。</p>
          </div>
          <div class="admin-header-actions">
            <button class="admin-button admin-button-primary" type="button" @click="startCreate">新しいプロジェクト</button>
            <button class="admin-button" type="button" @click="logout">ログアウト</button>
          </div>
        </header>

        <p v-if="notice" class="admin-notice" role="status">{{ notice }}</p>
        <p v-if="error" class="admin-error" role="alert">{{ error }}</p>

        <section v-if="draft" class="admin-panel">
          <div class="admin-panel-header">
            <h2>{{ draft.id ? 'プロジェクトを編集' : '新しいプロジェクト' }}</h2>
            <div class="admin-header-actions">
              <button class="admin-button admin-button-primary" type="button" :disabled="saving" @click="saveDraft">{{ saving ? '保存中...' : '保存' }}</button>
              <button class="admin-button" type="button" :disabled="saving" @click="cancelEdit">キャンセル</button>
            </div>
          </div>

          <div class="admin-grid">
            <label class="admin-field">
              <span class="admin-label">スラッグ（URL: /project/...）</span>
              <input v-model="draft.slug" class="admin-input" placeholder="tokumei-bot" required />
            </label>
            <label class="admin-field">
              <span class="admin-label">タイトル</span>
              <input v-model="draft.title" class="admin-input" placeholder="tokumei-bot" required />
            </label>
            <label class="admin-field admin-field-wide">
              <span class="admin-label">要約（カード・メタ情報）</span>
              <textarea v-model="draft.summary" class="admin-input" rows="2"></textarea>
            </label>
            <label class="admin-field admin-field-wide">
              <span class="admin-label">冒頭の紹介文（Markdown・任意）</span>
              <textarea v-model="draft.intro" class="admin-input" rows="3"></textarea>
            </label>

            <label class="admin-field">
              <span class="admin-label">README の内容</span>
              <select v-model="draft.readmeSource" class="admin-input">
                <option value="github">GitHub README を引用</option>
                <option value="manual">自分で入力</option>
                <option value="none">なし</option>
              </select>
            </label>
            <label class="admin-field">
              <span class="admin-label">GitHub リポジトリ名（y-exe/...）</span>
              <input v-model="draft.repo" class="admin-input" placeholder="tokumei-bot" />
            </label>

            <div v-if="draft.readmeSource === 'manual'" class="admin-field admin-field-wide">
              <span class="admin-label">本文（Markdown）</span>
              <div class="admin-editor">
                <textarea v-model="draft.body" class="admin-input admin-textarea" rows="14"></textarea>
                <div class="admin-preview">
                  <p class="admin-muted">プレビュー</p>
                  <ProjectDescription v-if="bodyPreview" :source="bodyPreview" />
                  <p v-else class="admin-muted">（本文なし）</p>
                </div>
              </div>
            </div>

            <label class="admin-field">
              <span class="admin-label">画像の取得方法</span>
              <select v-model="draft.galleryMode" class="admin-input">
                <option value="custom">カスタム画像（アップロード / URL）</option>
                <option value="github">GitHub の OGP 画像</option>
              </select>
            </label>
            <label class="admin-field">
              <span class="admin-label">更新日（YYYY-MM-DD・任意）</span>
              <input v-model="draft.updatedLabel" class="admin-input" placeholder="2026-12-31" />
            </label>

            <div v-if="draft.galleryMode === 'custom'" class="admin-field admin-field-wide">
              <span class="admin-label">画像</span>
              <div class="admin-images">
                <div v-for="(image, index) in draft.images" :key="`${image}-${index}`" class="admin-image-row">
                  <img :src="image" alt="" />
                  <span class="admin-image-url">{{ image }}</span>
                  <button class="admin-button admin-button-small" type="button" :disabled="index === 0" @click="moveImage(index, -1)">↑</button>
                  <button class="admin-button admin-button-small" type="button" :disabled="index === draft.images.length - 1" @click="moveImage(index, 1)">↓</button>
                  <button class="admin-button admin-button-small admin-button-danger" type="button" @click="removeImage(index)">削除</button>
                </div>
                <p v-if="!draft.images.length" class="admin-muted">画像はまだありません。</p>
              </div>
              <div class="admin-upload-row">
                <label class="admin-button">
                  {{ uploading ? 'アップロード中...' : '画像をアップロード' }}
                  <input class="admin-file-input" type="file" accept="image/png,image/jpeg,image/webp,image/gif" multiple :disabled="uploading" @change="uploadImages" />
                </label>
                <input v-model="imageUrlInput" class="admin-input" placeholder="画像 URL（https://... または /media/projects/...）" @keydown.enter.prevent="addImageUrl" />
                <button class="admin-button" type="button" @click="addImageUrl">URL を追加</button>
              </div>
              <p class="admin-muted admin-hint">PNG / JPEG / WebP / GIF・8MB まで。表示順は上からです。</p>
            </div>
            <p v-else class="admin-field-wide admin-muted">GitHub の OGP 画像を使用します（リポジトリ名が必要です）。</p>

            <label class="admin-field">
              <span class="admin-label">タグ（カンマ区切り）</span>
              <input v-model="draft.tagsText" class="admin-input" placeholder="discord, bot, chat" />
            </label>
            <label class="admin-field">
              <span class="admin-label">関連サイト URL</span>
              <input v-model="draft.homepage" class="admin-input" placeholder="https://example.com" />
            </label>
            <label class="admin-field admin-field-wide">
              <span class="admin-label">追加リンク（1行に1URL）</span>
              <textarea v-model="draft.linksText" class="admin-input" rows="3"></textarea>
            </label>
            <label class="admin-field">
              <span class="admin-label">主な言語（空なら GitHub から取得）</span>
              <input v-model="draft.language" class="admin-input" placeholder="TypeScript" />
            </label>
            <label class="admin-field">
              <span class="admin-label">ライセンス（空なら GitHub から取得）</span>
              <input v-model="draft.license" class="admin-input" placeholder="GPL-3.0" />
            </label>
            <label class="admin-checkbox admin-field-wide">
              <input v-model="draft.published" type="checkbox" />
              <span>公開する</span>
            </label>
          </div>

          <div class="admin-panel-footer">
            <button class="admin-button admin-button-primary" type="button" :disabled="saving" @click="saveDraft">{{ saving ? '保存中...' : '保存' }}</button>
            <button class="admin-button" type="button" :disabled="saving" @click="cancelEdit">キャンセル</button>
          </div>
        </section>

        <section class="admin-panel">
          <div class="admin-panel-header">
            <h2>プロジェクト一覧（{{ projects.length }}）</h2>
            <button class="admin-button" type="button" :disabled="loading" @click="loadProjects">{{ loading ? '読み込み中...' : '再読み込み' }}</button>
          </div>
          <p v-if="!projects.length && !loading" class="admin-muted">プロジェクトがありません。</p>
          <ul class="admin-list">
            <li v-for="(project, index) in projects" :key="project.id" class="admin-list-item">
              <span class="admin-order">{{ index + 1 }}</span>
              <img class="admin-thumb" :src="thumbnailFor(project)" alt="" />
              <div class="admin-list-main">
                <div class="admin-list-title">
                  <strong>{{ project.title }}</strong>
                  <span class="admin-muted">/project/{{ project.slug }}</span>
                  <span class="admin-pill" :class="project.published ? 'admin-pill-live' : 'admin-pill-draft'">{{ project.published ? '公開' : '非公開' }}</span>
                </div>
                <p class="admin-muted admin-list-meta">{{ project.repo || 'GitHub なし' }} ・ README: {{ project.readmeSource }} ・ 画像: {{ project.galleryMode === 'github' ? 'GitHub OGP' : `${project.images.length} 枚` }}</p>
              </div>
              <div class="admin-list-actions">
                <button class="admin-button admin-button-small" type="button" :disabled="index === 0" @click="moveProject(index, -1)">↑</button>
                <button class="admin-button admin-button-small" type="button" :disabled="index === projects.length - 1" @click="moveProject(index, 1)">↓</button>
                <button class="admin-button admin-button-small" type="button" @click="startEdit(project)">編集</button>
                <button class="admin-button admin-button-small" type="button" @click="togglePublished(project)">{{ project.published ? '非公開にする' : '公開する' }}</button>
                <button class="admin-button admin-button-small admin-button-danger" type="button" @click="removeProject(project)">削除</button>
              </div>
            </li>
          </ul>
        </section>
      </template>
    </div>
  </div>
</template>

<style scoped>
.admin-root {
  min-height: 100vh;
  background: #f4f5f9;
  color: #1d2233;
  font-family: Inter, 'Noto Sans JP', sans-serif;
  padding: 24px 16px 64px;
  box-sizing: border-box;
}
.admin-shell {
  max-width: 1120px;
  margin: 0 auto;
  display: flex;
  flex-direction: column;
  gap: 16px;
}
.admin-login {
  max-width: 420px;
  width: 100%;
  margin: 10vh auto 0;
  background: #fff;
  border: 1px solid #dde1ec;
  border-radius: 12px;
  padding: 28px;
  box-shadow: 0 8px 32px rgba(20, 30, 60, 0.08);
}
.admin-login form {
  display: flex;
  flex-direction: column;
  gap: 10px;
  margin-top: 16px;
}
.admin-header,
.admin-panel-header,
.admin-panel-footer {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}
.admin-header h1,
.admin-panel-header h2,
.admin-login h1 {
  margin: 0;
}
.admin-header-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}
.admin-panel {
  background: #fff;
  border: 1px solid #dde1ec;
  border-radius: 12px;
  padding: 20px;
  box-shadow: 0 4px 16px rgba(20, 30, 60, 0.04);
}
.admin-panel-footer {
  justify-content: flex-start;
  margin-top: 20px;
}
.admin-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 16px;
  margin-top: 20px;
}
.admin-field {
  display: flex;
  flex-direction: column;
  gap: 6px;
  min-width: 0;
}
.admin-field-wide {
  grid-column: 1 / -1;
}
.admin-label {
  font-size: 0.85rem;
  font-weight: 600;
  color: #3b4258;
}
.admin-input {
  width: 100%;
  box-sizing: border-box;
  border: 1px solid #cbd1e0;
  border-radius: 8px;
  padding: 9px 11px;
  font: inherit;
  font-size: 0.92rem;
  color: #1d2233;
  background: #fff;
}
.admin-input:focus {
  outline: 2px solid #5b7cfa;
  outline-offset: 1px;
  border-color: #5b7cfa;
}
.admin-textarea {
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  font-size: 0.85rem;
  resize: vertical;
}
.admin-editor {
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
  gap: 12px;
}
.admin-preview {
  border: 1px solid #dde1ec;
  border-radius: 8px;
  padding: 10px 14px;
  background: #fafbfe;
  overflow: auto;
  max-height: 340px;
}
.admin-button {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  border: 1px solid #cbd1e0;
  border-radius: 8px;
  background: #fff;
  color: #1d2233;
  padding: 8px 14px;
  font: inherit;
  font-size: 0.88rem;
  font-weight: 600;
  cursor: pointer;
  white-space: nowrap;
}
.admin-button:hover:not(:disabled) {
  background: #eef1f9;
}
.admin-button:disabled {
  opacity: 0.55;
  cursor: not-allowed;
}
.admin-button-primary {
  background: #3d5afe;
  border-color: #3d5afe;
  color: #fff;
}
.admin-button-primary:hover:not(:disabled) {
  background: #2f49e0;
}
.admin-button-danger {
  color: #b3261e;
  border-color: #e5b4b0;
}
.admin-button-small {
  padding: 5px 9px;
  font-size: 0.8rem;
}
.admin-muted {
  color: #6b7285;
  font-size: 0.88rem;
  margin: 4px 0;
}
.admin-hint {
  font-size: 0.8rem;
}
.admin-error {
  color: #b3261e;
  background: #fdecea;
  border: 1px solid #f2c1bd;
  border-radius: 8px;
  padding: 8px 12px;
  font-size: 0.88rem;
}
.admin-notice {
  color: #1c5e34;
  background: #e8f6ed;
  border: 1px solid #b8dfc4;
  border-radius: 8px;
  padding: 8px 12px;
  font-size: 0.88rem;
}
.admin-checkbox {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 0.92rem;
}
.admin-images {
  display: flex;
  flex-direction: column;
  gap: 8px;
}
.admin-image-row {
  display: flex;
  align-items: center;
  gap: 8px;
  border: 1px solid #e3e7f0;
  border-radius: 8px;
  padding: 6px;
}
.admin-image-row img {
  width: 72px;
  height: 40px;
  object-fit: cover;
  border-radius: 4px;
  background: #eef1f9;
  flex: none;
}
.admin-image-url {
  flex: 1;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-size: 0.8rem;
  color: #4b5268;
}
.admin-upload-row {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  margin-top: 10px;
}
.admin-upload-row .admin-input {
  flex: 1;
  min-width: 200px;
}
.admin-file-input {
  display: none;
}
.admin-list {
  list-style: none;
  margin: 16px 0 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 8px;
}
.admin-list-item {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 12px;
  border: 1px solid #e3e7f0;
  border-radius: 10px;
  padding: 10px 12px;
}
.admin-order {
  width: 22px;
  text-align: center;
  color: #8a91a6;
  font-size: 0.82rem;
}
.admin-thumb {
  width: 72px;
  height: 40px;
  object-fit: cover;
  border-radius: 4px;
  background: #eef1f9;
  flex: none;
}
.admin-list-main {
  flex: 1;
  min-width: 200px;
}
.admin-list-title {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
}
.admin-list-meta {
  font-size: 0.78rem;
}
.admin-pill {
  font-size: 0.72rem;
  font-weight: 700;
  border-radius: 999px;
  padding: 2px 8px;
}
.admin-pill-live {
  background: #e8f6ed;
  color: #1c5e34;
}
.admin-pill-draft {
  background: #eef1f9;
  color: #6b7285;
}
.admin-list-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}
@media (max-width: 760px) {
  .admin-grid,
  .admin-editor {
    grid-template-columns: 1fr;
  }
}
</style>
