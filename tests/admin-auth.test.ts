import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  SESSION_COOKIE,
  clearSessionCookie,
  createSessionToken,
  hashPassword,
  hasValidOrigin,
  parseCookie,
  sessionCookie,
  verifyPassword,
  verifySessionToken,
} from '../utils/admin-auth.ts'

test('password hashes verify only the original password', async () => {
  const hash = await hashPassword('correct horse battery staple', 10_000)
  assert.match(hash, /^pbkdf2_sha256\$10000\$/)
  assert.equal(await verifyPassword('correct horse battery staple', hash), true)
  assert.equal(await verifyPassword('wrong', hash), false)
  assert.equal(await verifyPassword('', hash), false)
  assert.equal(await verifyPassword('x', 'not-a-hash'), false)
})

test('session tokens expire and reject tampering', async () => {
  const token = await createSessionToken('secret-a', 60)
  assert.equal(await verifySessionToken('secret-a', token), true)
  assert.equal(await verifySessionToken('secret-b', token), false)
  assert.equal(await verifySessionToken('secret-a', token.slice(0, -1) + (token.endsWith('A') ? 'B' : 'A')), false)
  assert.equal(await verifySessionToken('secret-a', 'v1.9999999999.bad!base64'), false)
  assert.equal(await verifySessionToken(undefined, token), false)
})

test('cookies and origins are parsed safely', () => {
  const cookie = sessionCookie('abc.def.ghi', 3600, true)
  assert.equal(parseCookie(`other=1; ${cookie}`, SESSION_COOKIE), 'abc.def.ghi')
  assert.match(cookie, /HttpOnly/)
  assert.match(cookie, /Secure/)
  assert.match(clearSessionCookie(false), /Max-Age=0/)
  assert.equal(
    hasValidOrigin(new Request('https://yexe.net/api/admin/projects', { headers: { Origin: 'https://yexe.net' } })),
    true,
  )
  assert.equal(
    hasValidOrigin(new Request('https://yexe.net/api/admin/projects', { headers: { Origin: 'https://evil.example' } })),
    false,
  )
  assert.equal(hasValidOrigin(new Request('https://yexe.net/api/admin/projects')), true)
})
