import { parseTranscript, type ParsedTranscript, type ReadRange, type TimeBase } from '@/lib/domain/transcript'

export const SAMPLE_SIZE = 20
export const PASS_COUNT = 18
export const MAX_BAD_SPLITS = 1

export interface TrialMark {
  text?: boolean
  time?: boolean
}

/** 받아쓰기 시험 한 번의 기록. 키는 넣지 않는다. */
export interface Trial {
  version: 1
  model: string
  videoId: string
  range: ReadRange
  requestedAt: string
  elapsedMs: number
  usage: { total_input_tokens?: number; total_output_tokens?: number; total_thought_tokens?: number }
  /** AI의 답 그대로. 검사 방법을 바꿔도 다시 읽을 수 있다. */
  text: string
  /** 사람이 고른 시간 기준. 없으면 짐작한 값을 쓴다. */
  base?: TimeBase
  /** 문장 번호마다 들어 본 결과 */
  marks: Record<string, TrialMark>
  /** 대화 중간에서 나뉜 곳. 뒤쪽 대화의 순서 */
  badSplits: number[]
}

export function countMarks(marks: Trial['marks'], ids: number[], key: keyof TrialMark) {
  const values = ids.map((id) => marks[id]?.[key])
  return { good: values.filter((value) => value === true).length, checked: values.filter((v) => v !== undefined).length }
}

/** 저장한 시험을 다시 읽는다. 형식이 다르면 이유를 돌려준다. */
export function readTrial(json: string): { ok: true; trial: Trial } | { ok: false; reason: string } {
  let data: Partial<Trial> | null
  try {
    data = JSON.parse(json) as Partial<Trial> | null
  } catch {
    return { ok: false, reason: 'JSON 파일이 아니에요.' }
  }
  const valid =
    data?.version === 1 &&
    typeof data.model === 'string' &&
    typeof data.videoId === 'string' &&
    /^[\w-]{11}$/.test(data.videoId) &&
    typeof data.range?.from === 'number' &&
    typeof data.range.to === 'number' &&
    typeof data.elapsedMs === 'number' &&
    typeof data.requestedAt === 'string' &&
    typeof data.text === 'string'
  if (!valid) return { ok: false, reason: '받아쓰기 시험에서 저장한 파일이 아니에요.' }
  const parsed: ParsedTranscript = parseTranscript(data!.text!)
  if (!parsed.ok) return parsed
  return {
    ok: true,
    trial: { ...(data as Trial), usage: data!.usage ?? {}, marks: data!.marks ?? {}, badSplits: data!.badSplits ?? [] },
  }
}
