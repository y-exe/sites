import { isAdminRequest } from '../../../utils/admin-auth.ts'
import type { AdminEnv } from '../../../utils/admin-api.ts'
import type { FunctionContext } from '../../../utils/cloudflare.ts'

export const onRequestGet = async ({ request, env }: FunctionContext<AdminEnv>) => {
  const authenticated = await isAdminRequest(request, env.SESSION_SECRET)
  return Response.json({ authenticated }, { headers: { 'Cache-Control': 'no-store' } })
}
