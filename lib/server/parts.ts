import 'server-only'
import { createNeonAuth } from '@neon/auth/next/server'
import { neon } from '@neondatabase/serverless'
import { isAllowed, type Account } from '@/lib/server/allowed'
import { notebookUrl } from '@/lib/server/db-url'
import type { ServerParts, Visitor } from '@/lib/server/handlers'
import { databaseRows } from '@/lib/server/rows'

function env(name: string): string {
  const value = process.env[name]
  if (!value) throw new Error(`환경 변수 ${name}이 없어요. docs/08-db.md 5장을 보세요.`)
  return value
}

/** 빌드할 때는 환경 변수가 없을 수 있어 요청이 올 때 만든다. */
let auth: ReturnType<typeof createNeonAuth> | undefined
export const getAuth = () =>
  (auth ??= createNeonAuth({
    baseUrl: env('NEON_AUTH_BASE_URL'),
    cookies: { secret: env('NEON_AUTH_COOKIE_SECRET') },
  }))

async function visitor(): Promise<Visitor> {
  const { data } = await getAuth().getSession()
  const userId = data?.user?.id
  if (!userId) return { kind: 'signed-out' }
  // 쿠키에 든 정보는 몇 분 늦을 수 있어, 계정은 늘 DB에서 다시 본다.
  const sql = neon(env('DATABASE_URL'))
  const [account] = (await sql`
    select u.email, u."emailVerified" as verified,
      array(select a."providerId" from neon_auth.account a where a."userId" = u.id) as providers
    from neon_auth."user" u
    where u.id = ${userId} and not coalesce(u.banned, false)`) as Account[]
  if (!account) return { kind: 'signed-out' }
  return isAllowed(account, process.env.ALLOWED_EMAILS)
    ? { kind: 'owner', userId, email: account.email }
    : { kind: 'stranger' }
}

export const serverParts = (): ServerParts => ({
  visitor,
  rows: databaseRows(notebookUrl(env('DATABASE_URL'), process.env.VERCEL_ENV)),
})
