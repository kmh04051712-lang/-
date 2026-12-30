import type { DiffInput } from '@/lib/ai/diff'
import type { ExtractInput } from '@/lib/ai/extract'
import type { TranscribeInput } from '@/lib/ai/transcribe'
import type { CheckInput, UsageInput } from '@/lib/ai/usage'

/** 브라우저가 서버에 맡길 수 있는 AI 요청. 지시문과 모델은 서버가 정한다 (D47). */
export interface AiInputs {
  transcribe: TranscribeInput
  extract: ExtractInput
  usage: UsageInput
  check: CheckInput
  diff: DiffInput
}
export type AiTask = keyof AiInputs
