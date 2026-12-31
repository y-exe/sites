import { json, requireAdmin } from '../../../../utils/admin-api.ts'
import type { AdminEnv } from '../../../../utils/admin-api.ts'
import type { FunctionContext } from '../../../../utils/cloudflare.ts'
import { triggerDeployHook } from '../../../../utils/deploy-hook.ts'
import { validateProjectInput } from '../../../../utils/projects.ts'
import { createProject, listProjects, slugExists } from '../../../../utils/projects-db.ts'

export const onRequestGet = async ({ request, env }: FunctionContext<AdminEnv>) => {
  const denied = await requireAdmin(request, env)
  if (denied) return denied
  const db = env.DB
  if (!db) return json({ error: 'データベースが設定されていません。' }, 503)
  return json(await listProjects(db))
}

export const onRequestPost = async ({ request, env, waitUntil }: FunctionContext<AdminEnv>) => {
  const denied = await requireAdmin(request, env)
  if (denied) return denied
  const db = env.DB
  if (!db) return json({ error: 'データベースが設定されていません。' }, 503)
  let raw: unknown
  try {
    raw = await request.json()
  } catch {
    return json({ error: '入力が不正です。' }, 400)
  }
  const parsed = validateProjectInput(raw)
  if (!parsed.ok) return json({ error: parsed.error }, 400)
  if (await slugExists(db, parsed.value.slug)) return json({ error: '同じスラッグが既にあります。' }, 409)
  const project = await createProject(db, parsed.value)
  await triggerDeployHook(env, waitUntil)
  return json(project, 201)
}
