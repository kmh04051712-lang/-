import { AiError, classifyError } from '@/lib/ai/errors'

const ENDPOINT = 'https://generativelanguage.googleapis.com/v1beta/interactions'

export const MODELS = ['gemini-3.5-flash-lite', 'gemini-3.8-flash'] as const
export type ModelId = (typeof MODELS)[number]

export interface Usage {
  total_input_tokens?: number
  total_output_tokens?: number
  total_thought_tokens?: number
}

export interface GeminiResult {
  text: string
  usage: Usage
}

export interface GeminiOptions {
  apiKey: string
  signal?: AbortSignal
  /** 지금까지 받은 글자 전체 */
  onText?: (text: string) => void
  /** 몇 번째 다시 시도인지 (1부터) */
  onRetry?: (attempt: number) => void
  /** 시험에서만 바꾼다. */
  fetchImpl?: typeof fetch
  retryDelays?: number[]
  stallAfter?: number
}

interface StreamEvent {
  event_type?: string
  delta?: { type?: string; text?: string }
  interaction?: { status?: string; usage?: Usage }
  error?: { code?: string; message?: string }
}

/** 요청이 잠시 몰리면 4번까지, 2분 남짓 다시 한다 (PRD 7장). */
const RETRY_DELAYS = [5_000, 20_000, 40_000, 60_000]
export const MAX_RETRIES = RETRY_DELAYS.length
/**
 * 이만큼 아무것도 오지 않으면 끊고 요청이 몰린 것으로 본다. 답도 오류도 없이 멈춘 적이 있다 (2026-12-29).
 * 10분 영상은 첫 답까지 1분 넘게 걸리기도 해서 넉넉히 둔다.
 */
const STALL_AFTER = 180_000
const STALLED = '오래 기다려도 답이 없어요.'
/** 멈춘 요청은 한 번에 3분씩 걸려서 2번까지만 다시 한다. */
const MAX_STALL_RETRIES = 2

const isAbort = (error: unknown) => error instanceof DOMException && error.name === 'AbortError'

function wait(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    const abort = () => {
      clearTimeout(timer)
      reject(new DOMException('취소함', 'AbortError'))
    }
    const timer = setTimeout(() => {
      signal?.removeEventListener('abort', abort)
      resolve()
    }, ms)
    if (signal?.aborted) abort()
    else signal?.addEventListener('abort', abort, { once: true })
  })
}

/**
 * Gemini에 한 번 묻고 답을 글자로 받는다. 끝까지 온전히 받은 답만 돌려준다.
 * 키는 헤더로만 보내고, store: false로 구글이 요청을 따로 보관하지 않게 한다.
 */
export async function askGemini(body: Record<string, unknown>, options: GeminiOptions): Promise<GeminiResult> {
  const delays = options.retryDelays ?? RETRY_DELAYS
  let stalls = 0
  for (let attempt = 0; ; attempt += 1) {
    try {
      return await askOnce(body, options)
    } catch (error) {
      if (!(error instanceof AiError) || error.kind !== 'busy' || attempt >= delays.length) throw error
      if (error.detail === STALLED && ++stalls > MAX_STALL_RETRIES) throw error
      options.onRetry?.(attempt + 1)
      await wait(delays[attempt], options.signal)
    }
  }
}

async function askOnce(body: Record<string, unknown>, options: GeminiOptions): Promise<GeminiResult> {
  const { apiKey, signal, onText, fetchImpl = fetch, stallAfter = STALL_AFTER } = options
  const stalled = new AbortController()
  let timer: ReturnType<typeof setTimeout> | undefined
  const alive = () => {
    clearTimeout(timer)
    timer = setTimeout(() => stalled.abort(), stallAfter)
  }
  let text = ''
  let end: StreamEvent['interaction'] | undefined

  alive()
  try {
    const response = await fetchImpl(ENDPOINT, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey },
      body: JSON.stringify({ ...body, stream: true, store: false }),
      signal: signal ? AbortSignal.any([signal, stalled.signal]) : stalled.signal,
    })
    if (!response.ok) throw classifyError(response.status, await response.json().catch(() => null))
    if (!response.body) throw new AiError('unknown', '답이 비어 있어요.')

    for await (const event of readEvents(response.body)) {
      alive()
      if (event.event_type === 'error') throw classifyError(0, event)
      if (event.event_type === 'step.delta' && event.delta?.type === 'text') {
        text += event.delta.text ?? ''
        onText?.(text)
      }
      if (event.event_type === 'interaction.completed') end = event.interaction
    }
  } catch (error) {
    if (stalled.signal.aborted && !signal?.aborted) throw new AiError('busy', STALLED)
    if (error instanceof AiError || isAbort(error)) throw error
    // 연결이 안 되거나 받는 도중에 끊기면 fetch는 TypeError를 던진다.
    if (error instanceof TypeError) throw new AiError('offline', error.message)
    throw new AiError('unknown', String(error))
  } finally {
    clearTimeout(timer)
  }

  // 답이 다 온 뒤에 취소했어도 쓰지 않는다.
  if (signal?.aborted) throw new DOMException('취소함', 'AbortError')
  if (!end) throw new AiError('truncated', '답이 끝나기 전에 연결이 끝났어요.')
  if (end.status !== 'completed') throw new AiError('truncated', `상태: ${end.status}`)
  return { text, usage: end.usage ?? {} }
}

async function* readEvents(stream: ReadableStream<Uint8Array>): AsyncGenerator<StreamEvent> {
  const reader = stream.getReader()
  const decoder = new TextDecoder()
  let buffer = ''
  try {
    for (;;) {
      const { done, value } = await reader.read()
      buffer += done ? `${decoder.decode()}\n` : decoder.decode(value, { stream: true })
      const lines = buffer.split(/\r?\n/)
      buffer = lines.pop() ?? ''
      for (const line of lines) {
        if (!line.startsWith('data:')) continue
        const data = line.slice(5).trim()
        if (!data || data === '[DONE]') continue
        try {
          yield JSON.parse(data) as StreamEvent
        } catch (error) {
          if (error instanceof SyntaxError) throw new AiError('format', '답의 조각을 읽을 수 없어요.')
          throw error
        }
      }
      if (done) return
    }
  } finally {
    void reader.cancel().catch(() => {})
  }
}
