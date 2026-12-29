import { describe, expect, it, vi } from 'vitest'
import { AiError, classifyError } from '@/lib/ai/errors'
import { askGemini, MAX_RETRIES } from '@/lib/ai/gemini'
import { transcribeRequest } from '@/lib/ai/transcribe'

const KEY = 'test-key'
const delta = (text: string) => ({ event_type: 'step.delta', delta: { type: 'text', text } })
const completed = (status = 'completed') => ({
  event_type: 'interaction.completed',
  interaction: { status, usage: { total_output_tokens: 7 } },
})

/** 이벤트를 size바이트씩 잘라 보낸다. 한글과 줄이 조각 사이에 걸리게 한다. */
function stream(events: unknown[], size = 7): Response {
  const bytes = new TextEncoder().encode(
    `${events.map((event) => `event: x\r\ndata: ${JSON.stringify(event)}\r\n\r\n`).join('')}data: [DONE]\n\n`,
  )
  return new Response(
    new ReadableStream({
      start(controller) {
        for (let i = 0; i < bytes.length; i += size) controller.enqueue(bytes.slice(i, i + size))
        controller.close()
      },
    }),
  )
}

const failure = (status: number, code: string) =>
  new Response(JSON.stringify({ error: { code, message: 'm' } }), { status })

const ask = (fetchImpl: typeof fetch, extra = {}) =>
  askGemini({ model: 'm' }, { apiKey: KEY, fetchImpl, retryDelays: [0, 0], ...extra })

describe('askGemini', () => {
  it('조각난 답을 이어 붙인다', async () => {
    const thought = { event_type: 'step.delta', delta: { type: 'thought_signature', signature: 'x' } }
    const result = await ask(async () => stream([thought, delta('{"a":"막차'), delta('를"}'), completed()]))
    expect(result).toEqual({ text: '{"a":"막차를"}', usage: { total_output_tokens: 7 } })
  })

  it('키는 헤더에만 넣고, 보관하지 않게 요청한다', async () => {
    const fetchImpl = vi.fn(async (_url: unknown, _init?: RequestInit) => stream([completed()]))
    await ask(fetchImpl as typeof fetch)
    const [url, init] = fetchImpl.mock.calls[0]
    expect(String(url)).not.toContain(KEY)
    expect(String(init?.body)).not.toContain(KEY)
    expect(init?.headers).toMatchObject({ 'x-goog-api-key': KEY })
    expect(JSON.parse(String(init?.body))).toMatchObject({ store: false, stream: true })
  })

  it.each([
    ['끝 알림이 없음', [delta('{')]],
    ['길이 제한에 걸림', [delta('{'), completed('incomplete')]],
  ])('%s이면 잘린 답으로 본다', async (_, events) => {
    await expect(ask(async () => stream(events))).rejects.toMatchObject({ kind: 'truncated' })
  })

  it('몰리면 정한 횟수까지 다시 한다', async () => {
    const onRetry = vi.fn()
    const fetchImpl = vi.fn(async () => failure(503, 'service_unavailable'))
    await expect(ask(fetchImpl, { onRetry })).rejects.toMatchObject({ kind: 'busy' })
    expect(fetchImpl).toHaveBeenCalledTimes(3)
    expect(onRetry.mock.calls).toEqual([[1], [2]])
  })

  it('처음 값은 5, 20, 40, 60초 뒤로 4번이다', async () => {
    vi.useFakeTimers()
    try {
      const start = Date.now()
      const at: number[] = []
      const result = ask(
        async () => {
          at.push((Date.now() - start) / 1000)
          return failure(503, 'service_unavailable')
        },
        { retryDelays: undefined },
      ).catch((error: unknown) => error)
      await vi.runAllTimersAsync()
      expect(await result).toMatchObject({ kind: 'busy' })
      expect(at).toEqual([0, 5, 25, 65, 125])
      expect(at.length - 1).toBe(MAX_RETRIES)
    } finally {
      vi.useRealTimers()
    }
  })

  it('답 없이 멈춘 요청은 2번까지만 다시 한다', async () => {
    const fetchImpl = vi.fn(
      (_url: unknown, init?: RequestInit) =>
        new Promise<Response>((_, reject) => init?.signal?.addEventListener('abort', () => reject(init.signal!.reason))),
    )
    await expect(
      ask(fetchImpl as typeof fetch, { stallAfter: 5, retryDelays: [0, 0, 0, 0] }),
    ).rejects.toMatchObject({ kind: 'busy' })
    expect(fetchImpl).toHaveBeenCalledTimes(3)
  })

  it('다시 해서 되면 그 답을 쓴다', async () => {
    const fetchImpl = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(failure(429, 'rate_limit_exceeded'))
      .mockResolvedValueOnce(stream([delta('ok'), completed()]))
    expect((await ask(fetchImpl)).text).toBe('ok')
  })

  it.each([
    [429, 'quota_exceeded', 'quota'],
    [401, 'authentication', 'key'],
    [400, 'safety', 'blocked'],
  ])('%s %s는 다시 하지 않는다', async (status, code, kind) => {
    const fetchImpl = vi.fn(async () => failure(status, code))
    await expect(ask(fetchImpl)).rejects.toMatchObject({ kind })
    expect(fetchImpl).toHaveBeenCalledTimes(1)
  })

  it('받는 도중의 오류도 구분한다', async () => {
    const error = { event_type: 'error', error: { code: 'recitation', message: 'm' } }
    await expect(ask(async () => stream([delta('{'), error]))).rejects.toMatchObject({ kind: 'copyright' })
  })

  it('인터넷이 끊기면 offline, 취소하면 AbortError', async () => {
    await expect(ask(() => Promise.reject(new TypeError('Failed to fetch')))).rejects.toMatchObject({ kind: 'offline' })
    await expect(ask(() => Promise.reject(new DOMException('x', 'AbortError')))).rejects.toMatchObject({
      name: 'AbortError',
    })
  })

  it('답이 온 뒤에 취소해도 쓰지 않는다', async () => {
    const controller = new AbortController()
    const late = async () => {
      controller.abort()
      return stream([delta('ok'), completed()])
    }
    await expect(ask(late, { signal: controller.signal })).rejects.toMatchObject({ name: 'AbortError' })
  })

  it('답도 오류도 없이 멈추면 끊고 다시 한다', async () => {
    let calls = 0
    const silent = (_url: unknown, init?: RequestInit) => {
      calls += 1
      if (calls > 1) return Promise.resolve(stream([delta('ok'), completed()]))
      return new Promise<Response>((_resolve, reject) =>
        init?.signal?.addEventListener('abort', () => reject(new DOMException('x', 'AbortError'))),
      )
    }
    await expect(ask(silent as never, { stallAfter: 20, retryDelays: [1] })).resolves.toMatchObject({ text: 'ok' })
    expect(calls).toBe(2)
  })

  it('다시 하려고 기다리는 중에도 취소된다', async () => {
    const controller = new AbortController()
    const asked = ask(async () => failure(503, 'service_unavailable'), {
      signal: controller.signal,
      retryDelays: [60_000],
      onRetry: () => queueMicrotask(() => controller.abort()),
    })
    await expect(asked).rejects.toMatchObject({ name: 'AbortError' })
  })
})

describe('classifyError', () => {
  it('실제로 받은 틀린 키 응답을 알아본다', () => {
    const body = [
      {
        error: {
          code: 400,
          message: 'API key not valid. Please pass a valid API key.',
          status: 'INVALID_ARGUMENT',
          details: [{ reason: 'API_KEY_INVALID' }],
        },
      },
    ]
    expect(classifyError(400, body).kind).toBe('key')
  })
  it('영상 끝을 넘은 구간과 없는 영상을 구분한다', () => {
    const message = 'Unable to process input: the file or media data is empty, corrupted, or malformed.'
    expect(classifyError(400, { error: { code: 'invalid_request', message } }).kind).toBe('range')
    expect(classifyError(403, { error: { code: 'permission_denied', message: 'm' } }).kind).toBe('video')
  })
  it('내용이 없어도 멈추지 않는다', () => {
    expect(classifyError(400, null)).toBeInstanceOf(AiError)
    expect(classifyError(502, null).kind).toBe('busy')
  })
})

it('구간을 초로 지정하고 영상을 지시문보다 앞에 둔다', () => {
  const { input } = transcribeRequest({ model: 'gemini-3.5-flash-lite', videoId: '9hE5-98ZeCg', from: 180, to: 780 })
  expect(input[0]).toMatchObject({
    type: 'video',
    uri: 'https://www.youtube.com/watch?v=9hE5-98ZeCg',
    processing: { type: 'static', start_offset: '180s', end_offset: '780s' },
  })
  expect(input[1].type).toBe('text')
})
