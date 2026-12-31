const encoder = new TextEncoder()

export const SESSION_COOKIE = 'yexe_admin'
const PASSWORD_SCHEME = 'pbkdf2_sha256'
const DEFAULT_ITERATIONS = 100_000

const toBase64 = (bytes: Uint8Array) => {
  let binary = ''
  for (const byte of bytes) binary += String.fromCharCode(byte)
  return btoa(binary)
}

const fromBase64 = (value: string) => {
  const binary = atob(value)
  return Uint8Array.from(binary, (char) => char.charCodeAt(0))
}

const toBase64Url = (bytes: Uint8Array) => toBase64(bytes).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')

const fromBase64Url = (value: string) => {
  const padded = value.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (value.length % 4)) % 4)
  return fromBase64(padded)
}

const timingSafeEqual = (left: Uint8Array, right: Uint8Array) => {
  if (left.length !== right.length) return false
  let diff = 0
  for (let index = 0; index < left.length; index++) diff |= (left[index] ?? 0) ^ (right[index] ?? 0)
  return diff === 0
}

const derivePassword = async (password: string, salt: Uint8Array, iterations: number) => {
  const key = await crypto.subtle.importKey('raw', encoder.encode(password), 'PBKDF2', false, ['deriveBits'])
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations }, key, 256)
  return new Uint8Array(bits)
}

export const hashPassword = async (password: string, iterations = DEFAULT_ITERATIONS) => {
  const salt = crypto.getRandomValues(new Uint8Array(16))
  const hash = await derivePassword(password, salt, iterations)
  return `${PASSWORD_SCHEME}$${iterations}$${toBase64(salt)}${'$'}${toBase64(hash)}`
}

export const verifyPassword = async (password: string, stored: string | undefined) => {
  if (!password || !stored) return false
  const parts = stored.split('$')
  if (parts.length !== 4 || parts[0] !== PASSWORD_SCHEME) return false
  const iterations = Number(parts[1])
  if (!Number.isInteger(iterations) || iterations < 10_000 || iterations > 1_000_000) return false
  const saltPart = parts[2]
  const hashPart = parts[3]
  if (!saltPart || !hashPart) return false
  try {
    const salt = fromBase64(saltPart)
    const expected = fromBase64(hashPart)
    const actual = await derivePassword(password, salt, iterations)
    return timingSafeEqual(actual, expected)
  } catch {
    return false
  }
}

const sign = async (secret: string, payload: string) => {
  const key = await crypto.subtle.importKey('raw', encoder.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, [
    'sign',
  ])
  const signature = await crypto.subtle.sign('HMAC', key, encoder.encode(payload))
  return toBase64Url(new Uint8Array(signature))
}

export const createSessionToken = async (secret: string, maxAgeSeconds: number) => {
  const expires = Math.floor(Date.now() / 1000) + maxAgeSeconds
  const payload = `v1.${expires}`
  return `${payload}.${await sign(secret, payload)}`
}

export const verifySessionToken = async (secret: string | undefined, token: string | undefined | null) => {
  if (!secret || !token) return false
  const parts = token.split('.')
  if (parts.length !== 3 || parts[0] !== 'v1') return false
  const expires = Number(parts[1])
  if (!Number.isFinite(expires)) return false
  let expected: Uint8Array
  try {
    expected = fromBase64Url(await sign(secret, `${parts[0]}.${parts[1]}`))
  } catch {
    return false
  }
  const signaturePart = parts[2]
  if (!signaturePart) return false
  let actual: Uint8Array
  try {
    actual = fromBase64Url(signaturePart)
  } catch {
    return false
  }
  if (!timingSafeEqual(actual, expected)) return false
  return expires > Math.floor(Date.now() / 1000)
}

export const parseCookie = (header: string | null, name: string) => {
  if (!header) return undefined
  for (const part of header.split(';')) {
    const separator = part.indexOf('=')
    if (separator < 0) continue
    if (part.slice(0, separator).trim() === name) return part.slice(separator + 1).trim()
  }
  return undefined
}

export const isAdminRequest = async (request: Request, secret: string | undefined) =>
  verifySessionToken(secret, parseCookie(request.headers.get('cookie'), SESSION_COOKIE))

export const isSecureRequest = (request: Request) => {
  const url = new URL(request.url)
  return url.protocol === 'https:' || !['localhost', '127.0.0.1'].includes(url.hostname)
}

export const sessionCookie = (token: string, maxAgeSeconds: number, secure: boolean) =>
  `${SESSION_COOKIE}=${token}; Path=/; HttpOnly;${secure ? ' Secure;' : ''} SameSite=Lax; Max-Age=${maxAgeSeconds}`

export const clearSessionCookie = (secure: boolean) =>
  `${SESSION_COOKIE}=; Path=/; HttpOnly;${secure ? ' Secure;' : ''} SameSite=Lax; Max-Age=0`

export const hasValidOrigin = (request: Request) => {
  const origin = request.headers.get('origin')
  if (!origin) return true
  try {
    return new URL(origin).host === new URL(request.url).host
  } catch {
    return false
  }
}
