import 'server-only'
import type { AccountParts } from '@/lib/server/account'
import { databaseAccounts } from '@/lib/server/accounts-db'
import type { AiParts } from '@/lib/server/ai'
import { notebookUrl } from '@/lib/server/db-url'
import type { ServerParts, Visitor } from '@/lib/server/handlers'
import { databaseRows } from '@/lib/server/rows'
import { readSession } from '@/lib/server/session'

function env(name: string): string {
  const value = process.env[name]
  if (!value) throw new Error(`환경 변수 ${name}이 없어요. docs/08-db.md 5장을 보세요.`)
  return value
}

const databaseUrl = () => notebookUrl(env('DATABASE_URL'), process.env.VERCEL_ENV)

const visitorOf = (request: Request) => async (): Promise<Visitor> => {
  const userId = readSession(request.headers.get('cookie'), env('SESSION_SECRET'))
  const loginId = userId ? await databaseAccounts(databaseUrl()).loginIdOf(userId) : null
  return userId && loginId ? { kind: 'owner', userId, loginId } : { kind: 'signed-out' }
}

export const serverParts = (request: Request): ServerParts => ({
  visitor: visitorOf(request),
  rows: databaseRows(databaseUrl()),
})

export function accountParts(): AccountParts {
  const accounts = databaseAccounts(databaseUrl())
  return { accounts, take: accounts.take, sessionSecret: () => env('SESSION_SECRET'), secure: Boolean(process.env.VERCEL) }
}

/** Gemini 키를 읽는 곳은 여기뿐이다. 이 파일은 server-only라 브라우저 코드에서 불러오면 빌드가 실패한다. */
export const aiParts = (request: Request): AiParts => ({
  visitor: visitorOf(request),
  take: databaseAccounts(databaseUrl()).take,
  apiKey: () => env('GEMINI_API_KEY'),
  fetchImpl: fetch,
})
