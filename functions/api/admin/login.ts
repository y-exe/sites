import {
  createSessionToken,
  hasValidOrigin,
  isSecureRequest,
  sessionCookie,
  verifyPassword,
} from '../../../utils/admin-auth.ts'
import { json, type AdminEnv } from '../../../utils/admin-api.ts'
import type { FunctionContext } from '../../../utils/cloudflare.ts'

const SESSION_MAX_AGE = 7 * 24 * 60 * 60

export const onRequestPost = async ({ request, env }: FunctionContext<AdminEnv>) => {
  if (!hasValidOrigin(request)) return json({ error: '不正なリクエストです。' }, 403)
  if (!env.ADMIN_PASSWORD_HASH || !env.SESSION_SECRET) {
    return json({ error: '管理者ログインが設定されていません。' }, 503)
  }
  let password = ''
  try {
    const body = (await request.json()) as { password?: unknown }
    password = typeof body.password === 'string' ? body.password : ''
  } catch {
    return json({ error: '入力が不正です。' }, 400)
  }
  if (password.length > 500 || !(await verifyPassword(password, env.ADMIN_PASSWORD_HASH))) {
    await new Promise((resolve) => setTimeout(resolve, 500))
    return json({ error: 'パスワードが違います。' }, 401)
  }
  const token = await createSessionToken(env.SESSION_SECRET, SESSION_MAX_AGE)
  return json({ ok: true }, 200, {
    'Set-Cookie': sessionCookie(token, SESSION_MAX_AGE, isSecureRequest(request)),
  })
}
