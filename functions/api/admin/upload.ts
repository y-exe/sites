import { json, requireAdmin, type AdminEnv } from '../../../utils/admin-api.ts'
import type { FunctionContext } from '../../../utils/cloudflare.ts'

const MAX_BYTES = 8 * 1024 * 1024

const detectImage = (bytes: Uint8Array) => {
  if (bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47)
    return { ext: 'png', mime: 'image/png' }
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return { ext: 'jpg', mime: 'image/jpeg' }
  if (bytes[0] === 0x47 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x38)
    return { ext: 'gif', mime: 'image/gif' }
  if (
    bytes[0] === 0x52 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x46 &&
    bytes[8] === 0x57 &&
    bytes[9] === 0x45 &&
    bytes[10] === 0x42 &&
    bytes[11] === 0x50
  )
    return { ext: 'webp', mime: 'image/webp' }
  return null
}

export const onRequestPost = async ({ request, env }: FunctionContext<AdminEnv>) => {
  const denied = await requireAdmin(request, env)
  if (denied) return denied
  if (!env.MEDIA) return json({ error: '画像ストレージが設定されていません。' }, 503)
  let form: FormData
  try {
    form = await request.formData()
  } catch {
    return json({ error: '画像を読み取れませんでした。' }, 400)
  }
  const file = form.get('file')
  if (!(file instanceof File)) return json({ error: '画像ファイルを選択してください。' }, 400)
  if (file.size > MAX_BYTES) return json({ error: '画像は8MB以下にしてください。' }, 413)
  const buffer = await file.arrayBuffer()
  const image = detectImage(new Uint8Array(buffer, 0, Math.min(16, buffer.byteLength)))
  if (!image) return json({ error: 'PNG / JPEG / WebP / GIF 画像を選択してください。' }, 415)
  const key = `projects/${Date.now()}-${crypto.randomUUID().slice(0, 8)}.${image.ext}`
  await env.MEDIA.put(key, buffer, { metadata: { contentType: image.mime } })
  return json({ url: `/media/${key}` }, 201)
}
