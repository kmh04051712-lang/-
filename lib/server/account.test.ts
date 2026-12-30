import { expect, it } from 'vitest'
import { changeAccount, SIGNUPS_PER_DAY, type AccountParts } from '@/lib/server/account'
import { readSession, sessionCookie } from '@/lib/server/session'

const SECRET = 'secret-for-test'

function setup() {
  const users = new Map([['minho', 'u1']])
  const counts = new Map<string, number>()
  const parts: AccountParts = {
    accounts: {
      find: async (loginId) => users.get(loginId) ?? null,
      create: async (loginId) => {
        if (users.has(loginId)) return null
        users.set(loginId, `u${users.size + 1}`)
        return users.get(loginId)!
      },
    },
    take: async (name, limit) => {
      const next = (counts.get(name) ?? 0) + 1
      if (next > limit) return false
      counts.set(name, next)
      return true
    },
    sessionSecret: () => SECRET,
    secure: true,
  }
  const send = async (body: unknown, headers: Record<string, string> = {}) => {
    const answer = await changeAccount(parts, new Request('http://localhost/api/account', { method: 'POST', headers, body: JSON.stringify(body) }))
    const cookie = answer.headers.get('set-cookie')
    return { status: answer.status, cookie, user: readSession(cookie, SECRET) }
  }
  return { send, users }
}

it('있는 아이디로만 로그인한다. 대소문자와 앞뒤 빈칸은 가리지 않는다', async () => {
  const { send } = setup()
  expect(await send({ action: 'login', loginId: ' MinHo ' })).toMatchObject({ status: 200, user: 'u1' })
  expect(await send({ action: 'login', loginId: 'nobody' })).toMatchObject({ status: 404, cookie: null })
})

it('새 아이디로 가입하면 바로 로그인된다. 있는 아이디로는 가입할 수 없다', async () => {
  const { send, users } = setup()
  expect(await send({ action: 'signup', loginId: '민호_2', adult: true })).toMatchObject({ status: 200, user: 'u2' })
  expect(await send({ action: 'signup', loginId: 'MINHO', adult: true })).toMatchObject({ status: 409, cookie: null })
  expect(users.size).toBe(2)
})

it.each([
  ['나이를 확인하지 않음', { action: 'signup', loginId: 'new' }, {}, 400],
  ['막는 지역', { action: 'signup', loginId: 'new', adult: true }, { 'x-vercel-ip-country': 'GB' }, 451],
  ['쓸 수 없는 글자', { action: 'signup', loginId: 'a b', adult: true }, {}, 400],
  ['너무 짧음', { action: 'signup', loginId: 'a', adult: true }, {}, 400],
  ['모르는 일', { action: 'delete', loginId: 'minho' }, {}, 400],
])('%s: 가입하지 않는다', async (_, body, headers, status) => {
  const { send, users } = setup()
  expect(await send(body, headers as Record<string, string>)).toMatchObject({ status, cookie: null })
  expect(users.size).toBe(1)
})

it('한 주소에서 하루에 만들 수 있는 아이디 수를 넘지 못한다', async () => {
  const { send } = setup()
  for (let i = 0; i < SIGNUPS_PER_DAY; i += 1) expect((await send({ action: 'signup', loginId: `new${i}`, adult: true })).status).toBe(200)
  expect((await send({ action: 'signup', loginId: 'more', adult: true })).status).toBe(429)
})

it('쿠키는 코드로 읽을 수 없고, 고치거나 오래되면 쓸 수 없다', () => {
  const cookie = sessionCookie('u1', SECRET, true)
  expect(cookie).toMatch(/HttpOnly; SameSite=Lax; Secure$/)
  expect(readSession(cookie, SECRET)).toBe('u1')
  expect(readSession(cookie.replace('=u1.', '=u2.'), SECRET)).toBeNull()
  expect(readSession(cookie, 'other')).toBeNull()
  expect(readSession(cookie, SECRET, Date.now() + 181 * 24 * 60 * 60 * 1000)).toBeNull()
  expect(readSession(null, SECRET)).toBeNull()
})
