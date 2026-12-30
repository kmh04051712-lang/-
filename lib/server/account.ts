import { cleanLoginId } from '@/lib/account-id'
import { isClosedRegion } from '@/lib/server/region'
import { clearedCookie, sessionCookie } from '@/lib/server/session'

export interface Accounts {
  /** 사용자 번호. 없는 아이디면 null */
  find(loginId: string): Promise<string | null>
  /** 새 사용자 번호. 이미 있는 아이디면 null */
  create(loginId: string): Promise<string | null>
}

/** 오늘 name을 한 번 더 써도 되면 세고 true. 한도를 넘으면 세지 않고 false */
export type Take = (name: string, limit: number) => Promise<boolean>

export interface AccountParts {
  accounts: Accounts
  take: Take
  sessionSecret: () => string
  secure: boolean
}

/** 한 인터넷 주소에서 하루에 만들 수 있는 아이디 수. AI 한도를 아이디를 새로 만들어 피하지 못하게 한다. */
export const SIGNUPS_PER_DAY = 10

const reply = (status: number, body: object, cookie?: string) =>
  Response.json(body, {
    status,
    headers: { 'Cache-Control': 'private, no-store', ...(cookie ? { 'Set-Cookie': cookie } : {}) },
  })

/** 회원가입, 로그인, 로그아웃. 비밀번호는 없고 아이디만 본다 (D47). */
export async function changeAccount(parts: AccountParts, request: Request): Promise<Response> {
  try {
    const body = (await request.json().catch(() => null)) as Record<string, unknown> | null
    if (body?.action === 'logout') return reply(200, { ok: true }, clearedCookie(parts.secure))
    if (body?.action !== 'login' && body?.action !== 'signup') return reply(400, { error: 'bad-request' })

    const loginId = typeof body.loginId === 'string' ? cleanLoginId(body.loginId) : null
    if (!loginId) return reply(400, { error: 'bad-id' })
    const enter = (userId: string) =>
      reply(200, { ok: true }, sessionCookie(userId, parts.sessionSecret(), parts.secure))

    const known = await parts.accounts.find(loginId)
    if (body.action === 'login') return known ? enter(known) : reply(404, { error: 'unknown-id' })

    if (body.adult !== true) return reply(400, { error: 'not-adult' })
    if (isClosedRegion(request)) return reply(451, { error: 'region' })
    if (known) return reply(409, { error: 'taken' })
    const address = request.headers.get('x-real-ip') ?? 'local'
    if (!(await parts.take(`signup:${address}`, SIGNUPS_PER_DAY))) return reply(429, { error: 'too-many' })
    const created = await parts.accounts.create(loginId)
    return created ? enter(created) : reply(409, { error: 'taken' })
  } catch (error) {
    console.error('account api:', error instanceof Error ? error.message : 'unknown error')
    return reply(500, { error: 'server' })
  }
}
