import { diffRequest } from '@/lib/ai/diff'
import { AiError, classifyError, type AiErrorKind } from '@/lib/ai/errors'
import { readEvents, type StreamEvent } from '@/lib/ai/events'
import { extractRequest } from '@/lib/ai/extract'
import type { AiInputs, AiTask } from '@/lib/ai/tasks'
import { transcribeRequest } from '@/lib/ai/transcribe'
import { checkRequest, usageRequest } from '@/lib/ai/usage'
import { DEFAULT_MODEL, LEVELS } from '@/lib/domain/types'
import { MAX_VIDEO_SECONDS } from '@/lib/domain/video'
import type { Take } from '@/lib/server/account'
import type { Visitor } from '@/lib/server/handlers'
import { isClosedRegion } from '@/lib/server/region'

const ENDPOINT = 'https://generativelanguage.googleapis.com/v1beta/interactions'
/** 모두가 이 모델을 쓴다. 브라우저가 다른 모델을 보내도 무시한다. */
export const MODEL = DEFAULT_MODEL

/** 하루에 보낼 수 있는 AI 요청. 미국 태평양 시간 자정에 다시 센다. */
export const USER_PER_DAY = 50
export const TOTAL_PER_DAY = 450

const MAX_BODY_BYTES = 1_500_000
/** 지시문과 재료를 합친 글자 수 */
const MAX_PROMPT_CHARS = 200_000
/** Vercel이 5분에 끊기 전에 먼저 끝낸다. */
const MAX_WAIT = 285_000

export interface AiParts {
  visitor: () => Promise<Visitor>
  take: Take
  /** 서버에만 있는 키 */
  apiKey: () => string
  fetchImpl: typeof fetch
}

const BUILD: { [T in AiTask]: (input: AiInputs[T]) => object } = {
  transcribe: (input) => {
    const { videoId, from, to } = input
    const whole = [from, to].every((value) => Number.isInteger(value) && value >= 0)
    if (!/^[\w-]{11}$/.test(videoId) || !whole || to <= from || to - from > MAX_VIDEO_SECONDS) throw new TypeError('range')
    return transcribeRequest(input)
  },
  extract: (input) => {
    if (!LEVELS.includes(input.level)) throw new TypeError('level')
    return extractRequest(input)
  },
  usage: usageRequest,
  check: checkRequest,
  diff: diffRequest,
}

/** 지시문은 서버가 만든다. 그래서 이 주소로는 이 앱의 일만 시킬 수 있다. 잘못된 요청이면 null */
function buildRequest(text: string): string | null {
  try {
    const { task, input } = JSON.parse(text) as { task: AiTask; input: never }
    if (!Object.hasOwn(BUILD, task)) return null
    const body = JSON.stringify({ ...BUILD[task]({ ...(input as object), model: MODEL } as never), stream: true, store: false })
    return body.length > MAX_PROMPT_CHARS ? null : body
  } catch {
    return null
  }
}

const NO_STORE = { 'Cache-Control': 'private, no-store' }
/** 이유의 종류만 보낸다. Google이 보낸 문구는 넘기지 않는다. */
const refuse = (status: number, kind: AiErrorKind) => Response.json({ error: { kind } }, { status, headers: NO_STORE })

/**
 * 브라우저 대신 Gemini에 묻는다 (D47). 키는 Google로 가는 머리글에만 넣는다.
 * fetch의 오류 문구에는 머리글의 값이 들어갈 수 있어, 오류는 종류만 기록하고 내용은 남기지 않는다.
 */
export async function answerAi(parts: AiParts, request: Request): Promise<Response> {
  let body: string | null
  try {
    const who = await parts.visitor()
    if (who.kind !== 'owner') return refuse(401, 'signedOut')
    if (isClosedRegion(request)) return refuse(451, 'region')
    const text = await request.text()
    body = new TextEncoder().encode(text).length > MAX_BODY_BYTES ? null : buildRequest(text)
    if (!body) return refuse(400, 'unknown')
    if (!(await parts.take(`ai:${who.userId}`, USER_PER_DAY))) return refuse(429, 'quota')
    if (!(await parts.take('ai', TOTAL_PER_DAY))) return refuse(429, 'quota')
  } catch {
    console.error('ai api: 준비하지 못함')
    return refuse(500, 'busy')
  }

  const stop = new AbortController()
  const signal = AbortSignal.any([request.signal, stop.signal, AbortSignal.timeout(MAX_WAIT)])
  try {
    const key = parts.apiKey().trim()
    if (!/^[\x21-\x7e]+$/.test(key)) throw new AiError('key', '')
    const response = await parts.fetchImpl(ENDPOINT, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
      body,
      signal,
      // 다른 주소로 넘기면 키도 따라갈 수 있다.
      redirect: 'error',
      cache: 'no-store',
    })
    if (!response.ok) throw classifyError(response.status, await response.json().catch(() => null))
    if (!response.body) throw new AiError('truncated', '')
    return new Response(relay(response.body, () => stop.abort()), {
      headers: { ...NO_STORE, 'Content-Type': 'text/event-stream; charset=utf-8', 'X-Accel-Buffering': 'no' },
    })
  } catch (error) {
    const kind = error instanceof AiError ? error.kind : 'busy'
    console.error('ai api:', kind)
    return refuse(kind === 'quota' ? 429 : kind === 'busy' ? 503 : 502, kind)
  }
}

/** 화면에 필요한 것만 골라 새로 적어 보낸다. */
function safeEvent(event: StreamEvent): StreamEvent {
  if (event.event_type === 'error') {
    const { kind } = classifyError(0, event)
    const code = event.error?.code
    // 소문자와 _로만 된 정해진 코드만 남긴다. 문구는 남기지 않는다.
    console.error('ai api: 답하는 도중', kind, typeof code === 'string' && /^[a-z_]{1,40}$/.test(code) ? code : '')
    return { event_type: 'error', error: { kind } }
  }
  if (event.event_type === 'step.delta' && event.delta?.type === 'text') {
    return { event_type: 'step.delta', delta: { type: 'text', text: event.delta.text ?? '' } }
  }
  if (event.event_type === 'interaction.completed') {
    const { status, usage } = event.interaction ?? {}
    return {
      event_type: 'interaction.completed',
      interaction: {
        status,
        usage: {
          total_input_tokens: usage?.total_input_tokens,
          total_output_tokens: usage?.total_output_tokens,
          total_thought_tokens: usage?.total_thought_tokens,
        },
      },
    }
  }
  // 생각하는 동안에도 멈춘 것이 아님을 알린다.
  return { event_type: 'alive' }
}

function relay(stream: ReadableStream<Uint8Array>, stop: () => void): ReadableStream<Uint8Array> {
  const events = readEvents(stream)
  const encoder = new TextEncoder()
  const line = (event: StreamEvent) => encoder.encode(`data: ${JSON.stringify(event)}\n\n`)
  return new ReadableStream({
    async pull(controller) {
      try {
        const { done, value } = await events.next()
        if (done) controller.close()
        else controller.enqueue(line(safeEvent(value)))
      } catch (error) {
        // 도중에 끊기면 잘린 답이다.
        controller.enqueue(line({ event_type: 'error', error: { kind: error instanceof AiError ? error.kind : 'truncated' } }))
        controller.close()
      }
    },
    cancel: stop,
  })
}
