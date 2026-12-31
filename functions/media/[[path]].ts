import type { FunctionContext, KVNamespace } from '../../utils/cloudflare.ts'

interface Env {
  MEDIA?: KVNamespace
}

const contentTypes: Record<string, string> = {
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  gif: 'image/gif',
  webp: 'image/webp',
}

export const onRequestGet = async ({ params, env }: FunctionContext<Env>) => {
  const rawPath = params.path
  const key = (Array.isArray(rawPath) ? rawPath.join('/') : (rawPath ?? '')).trim()
  if (!/^projects\/[A-Za-z0-9._-]+$/.test(key) || key.includes('..')) return new Response('Not found', { status: 404 })
  if (!env.MEDIA) return new Response('Media store unavailable', { status: 503 })
  const buffer = await env.MEDIA.get(key, 'arrayBuffer')
  if (!buffer) return new Response('Not found', { status: 404 })
  const extension = key.split('.').pop()?.toLowerCase() ?? ''
  return new Response(buffer, {
    headers: {
      'Content-Type': contentTypes[extension] ?? 'application/octet-stream',
      'Cache-Control': 'public, max-age=31536000, immutable',
    },
  })
}
