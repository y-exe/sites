import { hasValidOrigin, isAdminRequest } from './admin-auth.ts'
import type { D1Database, KVNamespace } from './cloudflare.ts'

export interface AdminEnv {
  DB?: D1Database
  MEDIA?: KVNamespace
  ADMIN_PASSWORD_HASH?: string
  SESSION_SECRET?: string
  DEPLOY_HOOK_URL?: string
}

export const json = (data: unknown, status = 200, headers: Record<string, string> = {}) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...headers },
  })

export async function requireAdmin(request: Request, env: AdminEnv): Promise<Response | null> {
  if (!(await isAdminRequest(request, env.SESSION_SECRET))) return json({ error: '認証が必要です。' }, 401)
  if (!hasValidOrigin(request)) return json({ error: '不正なリクエストです。' }, 403)
  if (!env.DB) return json({ error: 'データベースが設定されていません。' }, 503)
  return null
}

export const parseId = (value: string | string[] | undefined) => {
  const text = Array.isArray(value) ? value[0] : value
  if (!text || !/^\d+$/.test(text)) return null
  const id = Number(text)
  return Number.isSafeInteger(id) && id > 0 ? id : null
}
