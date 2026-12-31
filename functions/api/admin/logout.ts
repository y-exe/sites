import { clearSessionCookie, hasValidOrigin, isSecureRequest } from '../../../utils/admin-auth.ts'
import { json } from '../../../utils/admin-api.ts'
import type { FunctionContext } from '../../../utils/cloudflare.ts'

export const onRequestPost = async ({ request }: FunctionContext<unknown>) => {
  if (!hasValidOrigin(request)) return json({ error: '不正なリクエストです。' }, 403)
  return json({ ok: true }, 200, { 'Set-Cookie': clearSessionCookie(isSecureRequest(request)) })
}
