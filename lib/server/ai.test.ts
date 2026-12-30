import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { answerAi, TOTAL_PER_DAY, USER_PER_DAY, type AiParts } from '@/lib/server/ai'

const KEY = 'AQ.secret-key-for-test'
const event = (value: unknown) => `data: ${JSON.stringify(value)}\n\n`
const delta = (text: string) => event({ event_type: 'step.delta', delta: { type: 'text', text } })
const done = event({ event_type: 'interaction.completed', interaction: { id: KEY, status: 'completed', usage: { total_output_tokens: 1 } } })

const CHECK = { task: 'check', input: { sentences: ['Hi.'] } }
const post = (body: unknown, headers: Record<string, string> = {}) =>
  new Request('http://localhost/api/ai', { method: 'POST', headers, body: typeof body === 'string' ? body : JSON.stringify(body) })

function setup(google: () => Promise<Response> = async () => new Response(delta('ok') + done), change: Partial<AiParts> = {}) {
  const fetchImpl = vi.fn(async (_url: unknown, _init?: RequestInit) => google())
  const take = vi.fn(async (_name: string, _limit: number) => true)
  const parts: AiParts = {
    visitor: async () => ({ kind: 'owner', userId: 'me', loginId: 'minho' }),
    take,
    apiKey: () => KEY,
    fetchImpl: fetchImpl as typeof fetch,
    ...change,
  }
  return { fetchImpl, take, ask: (request: Request) => answerAi(parts, request) }
}

let log: ReturnType<typeof vi.spyOn>
beforeEach(() => {
  log = vi.spyOn(console, 'error').mockImplementation(() => {})
})
afterEach(() => {
  // 어떤 경우에도 로그에 키가 남지 않는다.
  expect(JSON.stringify(log.mock.calls)).not.toContain(KEY)
  log.mockRestore()
})

const everything = async (response: Response) => JSON.stringify([...response.headers]) + (await response.text())

describe('키는 서버 밖으로 나가지 않는다', () => {
  it('Google로 가는 머리글에만 넣고, 다른 주소로 따라가지 않는다', async () => {
    const { ask, fetchImpl } = setup()
    const answer = await everything(await ask(post(CHECK)))
    const [url, init] = fetchImpl.mock.calls[0]
    expect(String(url)).toBe('https://generativelanguage.googleapis.com/v1beta/interactions')
    expect(init).toMatchObject({ redirect: 'error', headers: { 'x-goog-api-key': KEY } })
    expect(String(init?.body)).not.toContain(KEY)
    expect(JSON.parse(String(init?.body))).toMatchObject({ store: false, stream: true })
    expect(answer).toContain('ok')
    expect(answer).not.toContain(KEY)
  })

  it.each([
    ['오류 답', async () => new Response(JSON.stringify({ error: { code: 'x', message: `bad ${KEY}` } }), { status: 400, headers: { 'x-echo': KEY } })],
    ['도중의 오류', async () => new Response(delta('a') + event({ event_type: 'error', error: { code: 'x', message: KEY } }))],
    ['모르는 이벤트', async () => new Response(event({ event_type: 'other', key: KEY }) + done)],
    ['fetch의 오류', () => Promise.reject(new TypeError(`Headers.append: "${KEY}" is an invalid header value.`))],
    ['깨진 답', async () => new Response(`data: {"a": ${KEY}\n\n`)],
  ])('%s에 키가 있어도 넘기지 않는다', async (_, google) => {
    expect(await everything(await setup(google).ask(post(CHECK)))).not.toContain(KEY)
  })

  it.each([
    ['키가 없으면', () => { throw new Error('없음') }],
    ['키에 쓸 수 없는 글자가 있으면', () => `${KEY}\n한글`],
  ])('%s Google에 보내지 않는다', async (_, apiKey) => {
    const { ask, fetchImpl } = setup(undefined, { apiKey })
    const answer = await ask(post(CHECK))
    expect(answer.ok).toBe(false)
    expect(await everything(answer)).not.toContain(KEY)
    expect(fetchImpl).not.toHaveBeenCalled()
  })
})

describe('이 앱의 일만 시킬 수 있다', () => {
  it('로그인하지 않으면 401', async () => {
    const { ask, fetchImpl } = setup(undefined, { visitor: async () => ({ kind: 'signed-out' }) })
    expect((await ask(post(CHECK))).status).toBe(401)
    expect(fetchImpl).not.toHaveBeenCalled()
  })

  it('브라우저가 보낸 모델은 무시한다', async () => {
    const { ask, fetchImpl } = setup()
    await ask(post({ task: 'check', input: { model: 'expensive', sentences: ['Hi.'] } }))
    expect(JSON.parse(String(fetchImpl.mock.calls[0][1]?.body)).model).toBe('gemini-3.5-flash-lite')
  })

  const video = { videoId: '9hE5-98ZeCg', from: 0, to: 600 }
  it.each([
    ['JSON이 아님', '{'],
    ['모르는 일', { task: 'chat', input: {} }],
    ['물려받은 이름', { task: 'constructor', input: {} }],
    ['Gemini의 형식 그대로', { model: 'm', input: [{ type: 'text', text: 'hi' }] }],
    ['재료가 없음', { task: 'usage' }],
    ['다른 주소의 영상', { task: 'transcribe', input: { ...video, videoId: 'https://x.co' } }],
    ['너무 긴 구간', { task: 'transcribe', input: { ...video, to: 3601 } }],
    ['너무 긴 글', { task: 'check', input: { sentences: ['a'.repeat(300_000)] } }],
  ])('%s: 400이고 세지도 보내지도 않는다', async (_, body) => {
    const { ask, fetchImpl, take } = setup()
    expect((await ask(post(body))).status).toBe(400)
    expect(take).not.toHaveBeenCalled()
    expect(fetchImpl).not.toHaveBeenCalled()
  })

  it('한 사람과 모두의 하루 한도를 넘으면 보내지 않는다', async () => {
    const limits: [string, number][] = []
    for (const full of ['ai:me', 'ai']) {
      const take = async (name: string, limit: number) => (limits.push([name, limit]), name !== full)
      const { ask, fetchImpl } = setup(undefined, { take })
      const answer = await ask(post(CHECK))
      expect([answer.status, await answer.json()]).toEqual([429, { error: { kind: 'quota' } }])
      expect(fetchImpl).not.toHaveBeenCalled()
    }
    expect(limits).toEqual([['ai:me', USER_PER_DAY], ['ai:me', USER_PER_DAY], ['ai', TOTAL_PER_DAY]])
  })

  it('약관에서 막는 지역이면 보내지 않는다', async () => {
    const { ask, fetchImpl } = setup()
    expect((await ask(post(CHECK, { 'x-vercel-ip-country': 'DE' }))).status).toBe(451)
    expect(fetchImpl).not.toHaveBeenCalled()
    expect((await ask(post(CHECK, { 'x-vercel-ip-country': 'KR' }))).status).toBe(200)
  })
})
