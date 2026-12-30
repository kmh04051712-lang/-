import { createHmac, timingSafeEqual } from 'node:crypto'

const NAME = 'note_session'
/** 180일 */
const LASTS = 180 * 24 * 60 * 60

const sign = (text: string, secret: string) => createHmac('sha256', secret).update(text).digest('base64url')

const cookie = (value: string, maxAge: number, secure: boolean) =>
  `${NAME}=${value}; Path=/; Max-Age=${maxAge}; HttpOnly; SameSite=Lax${secure ? '; Secure' : ''}`

/** 로그인한 사용자의 번호를 서명해 둔다. 비밀 값을 모르면 만들거나 고칠 수 없다. */
export function sessionCookie(userId: string, secret: string, secure: boolean, now = Date.now()): string {
  const text = `${userId}.${Math.floor(now / 1000) + LASTS}`
  return cookie(`${text}.${sign(text, secret)}`, LASTS, secure)
}

export const clearedCookie = (secure: boolean) => cookie('', 0, secure)

/** 쿠키의 사용자 번호. 없거나, 고쳤거나, 오래됐으면 null */
export function readSession(header: string | null, secret: string, now = Date.now()): string | null {
  const value = header
    ?.split(';')
    .map((item) => item.trim())
    .find((item) => item.startsWith(`${NAME}=`))
    ?.slice(NAME.length + 1)
  const [userId, until, signature, ...rest] = value?.split('.') ?? []
  if (!userId || !until || !signature || rest.length > 0) return null
  const [given, wanted] = [signature, sign(`${userId}.${until}`, secret)].map((text) => Buffer.from(text))
  if (given.length !== wanted.length || !timingSafeEqual(given, wanted)) return null
  return Number(until) * 1000 > now ? userId : null
}
