import { json, requireAdmin, type AdminEnv } from '../../../utils/admin-api.ts'
import type { FunctionContext } from '../../../utils/cloudflare.ts'
import { triggerDeployHook } from '../../../utils/deploy-hook.ts'
import { reorderProjects } from '../../../utils/projects-db.ts'

export const onRequestPost = async ({ request, env, waitUntil }: FunctionContext<AdminEnv>) => {
  const denied = await requireAdmin(request, env)
  if (denied) return denied
  const db = env.DB
  if (!db) return json({ error: 'データベースが設定されていません。' }, 503)
  let ids: unknown
  try {
    const body = (await request.json()) as { ids?: unknown }
    ids = body.ids
  } catch {
    return json({ error: '入力が不正です。' }, 400)
  }
  if (
    !Array.isArray(ids) ||
    ids.length > 500 ||
    !ids.every((id) => typeof id === 'number' && Number.isSafeInteger(id) && id > 0) ||
    new Set(ids).size !== ids.length
  ) {
    return json({ error: '並び順が不正です。' }, 400)
  }
  await reorderProjects(db, ids as number[])
  await triggerDeployHook(env, waitUntil)
  return json({ ok: true })
}
