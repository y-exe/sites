import type { FunctionContext } from '../../utils/cloudflare.ts'
import { listProjects } from '../../utils/projects-db.ts'

interface Env {
  DB?: Parameters<typeof listProjects>[0]
}

export const onRequestGet = async ({ env }: FunctionContext<Env>) => {
  if (!env.DB) return Response.json([], { headers: { 'Cache-Control': 'no-store' } })
  try {
    const projects = await listProjects(env.DB, true)
    return Response.json(projects, { headers: { 'Cache-Control': 'no-store' } })
  } catch {
    return Response.json([], { status: 200, headers: { 'Cache-Control': 'no-store' } })
  }
}
