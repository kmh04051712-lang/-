export type AiErrorKind =
  | 'busy'
  | 'quota'
  | 'key'
  | 'video'
  /** 구간이 영상의 끝을 넘음 */
  | 'range'
  /** 말소리가 없음 */
  | 'silent'
  /** 받아쓰면서 중간을 크게 건너뜀 (D23) */
  | 'skipped'
  /** 끊긴 대화를 빼니 남는 내용이 없음 */
  | 'nothingLeft'
  /** 구글이 저작권을 이유로 답을 막음 (D26) */
  | 'copyright'
  /** 그 밖의 이유로 답을 막음 */
  | 'blocked'
  /** 앱의 로그인이 풀림 */
  | 'signedOut'
  /** AI를 쓸 수 없는 지역 (D47) */
  | 'region'
  | 'offline'
  | 'truncated'
  | 'format'
  | 'unknown'

/** kind로 안내를 고르고, 원래 내용은 detail에 남긴다. */
export class AiError extends Error {
  constructor(
    readonly kind: AiErrorKind,
    readonly detail: string,
  ) {
    super(detail)
    this.name = 'AiError'
  }
}

const BLOCKED = new Set([
  'safety',
  'language',
  'prohibited_content',
  'spii',
  'blocklist',
  'content_blocked',
])
const BUSY = new Set([
  'rate_limit_exceeded',
  'too_many_requests',
  'service_unavailable',
  'api_error',
  'deadline_exceeded',
  'gateway_timeout',
])

interface ErrorBody {
  kind?: unknown
  code?: unknown
  message?: unknown
  details?: { reason?: unknown }[]
}

/**
 * 오류의 모양은 두 가지다. 문서에는 {error: {code: "quota_exceeded"}}이지만,
 * 틀린 키를 넣으면 [{error: {code: 400, details: [{reason: "API_KEY_INVALID"}]}}]이 온다 (2026-12-29 확인).
 */
export function classifyError(status: number, body: unknown): AiError {
  const root = (Array.isArray(body) ? body[0] : body) as { error?: ErrorBody } | null | undefined
  const error = root?.error
  // 우리 서버는 이유의 종류만 보낸다.
  if (typeof error?.kind === 'string') return new AiError(error.kind as AiErrorKind, error.kind)
  const code = typeof error?.code === 'string' ? error.code : ''
  const message = typeof error?.message === 'string' ? error.message : ''
  const reasons = Array.isArray(error?.details) ? error.details.map((item) => item?.reason) : []
  const detail = [status || '', code, message].filter(Boolean).join(' · ') || '알 수 없는 오류'

  if (code === 'recitation') return new AiError('copyright', detail)
  if (BLOCKED.has(code)) return new AiError('blocked', detail)
  if (status === 401 || code === 'authentication' || reasons.includes('API_KEY_INVALID') || /api key/i.test(message)) {
    return new AiError('key', detail)
  }
  if (code === 'quota_exceeded' || (status === 429 && /per.?day|daily/i.test(message))) {
    return new AiError('quota', detail)
  }
  if (BUSY.has(code) || status === 429 || status >= 500) return new AiError('busy', detail)
  // 구간의 시작이 영상 길이를 넘으면 400 invalid_request로 온다 (2026-12-29 확인).
  if (/media data is empty/i.test(message)) return new AiError('range', detail)
  // 없는 영상은 403 permission_denied로 온다 (2026-12-29 확인). 비공개 영상은 아직 확인하지 못했다.
  if (status === 403 || code === 'permission_denied' || /video|youtube/i.test(message)) {
    return new AiError('video', detail)
  }
  return new AiError('unknown', detail)
}
