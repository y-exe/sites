import { json, parseId, requireAdmin, type AdminEnv } from '../../../../utils/admin-api.ts'
import type { FunctionContext } from '../../../../utils/cloudflare.ts'
import { triggerDeployHook } from '../../../../utils/deploy-hook.ts'
import { validateProjectInput } from '../../../../utils/projects.ts'
import { deleteProject, slugExists, updateProject } from '../../../../utils/projects-db.ts'

export const onRequestPut = async ({ request, env, params, waitUntil }: FunctionContext<AdminEnv>) => {
  const denied = await requireAdmin(request, env)
  if (denied) return denied
  const db = env.DB
  if (!db) return json({ error: 'データベースが設定されていません。' }, 503)
  const id = parseId(params.id)
  if (!id) return json({ error: 'IDが不正です。' }, 400)
  let raw: unknown
  try {
    raw = await request.json()
  } catch {
    return json({ error: '入力が不正です。' }, 400)
  }
  const parsed = validateProjectInput(raw)
  if (!parsed.ok) return json({ error: parsed.error }, 400)
  if (await slugExists(db, parsed.value.slug, id)) return json({ error: '同じスラッグが既にあります。' }, 409)
  const project = await updateProject(db, id, parsed.value)
  if (!project) return json({ error: 'プロジェクトが見つかりません。' }, 404)
  await triggerDeployHook(env, waitUntil)
  return json(project)
}

export const onRequestDelete = async ({ request, env, params, waitUntil }: FunctionContext<AdminEnv>) => {
  const denied = await requireAdmin(request, env)
  if (denied) return denied
  const db = env.DB
  if (!db) return json({ error: 'データベースが設定されていません。' }, 503)
  const id = parseId(params.id)
  if (!id) return json({ error: 'IDが不正です。' }, 400)
  const deleted = await deleteProject(db, id)
  if (!deleted) return json({ error: 'プロジェクトが見つかりません。' }, 404)
  await triggerDeployHook(env, waitUntil)
  return json({ ok: true })
}
