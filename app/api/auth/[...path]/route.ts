import { getAuth } from '@/lib/server/parts'

/** 이 앱이 쓰는 것만 Neon의 로그인으로 넘긴다. */
const USED = { GET: ['get-session'], POST: ['sign-in/social', 'sign-out'] }

type Context = { params: Promise<{ path: string[] }> }

const pass = (method: 'GET' | 'POST') => async (request: Request, context: Context) => {
  const { path } = await context.params
  if (!USED[method].includes(path.join('/'))) return new Response(null, { status: 404 })
  return getAuth().handler()[method](request, context)
}

export const GET = pass('GET')
export const POST = pass('POST')
