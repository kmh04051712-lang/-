import type { MaterialExpression } from '@/lib/domain/types'

/** 빈칸은 표현의 조각(parts)마다 하나이거나, 단어마다 하나다 (D29). 붙임표로 이은 말은 한 단어다. */

export const wordsOf = (part: string): string[] => part.trim().split(/\s+/)

/** 조각마다 쓴 답을 단어마다의 칸으로 나눈다. 단어가 칸보다 많으면 마지막 칸에 모은다. */
export const toWordInputs = (inputs: string[], parts: string[]): string[] =>
  parts.flatMap((part, index) => {
    const size = wordsOf(part).length
    const typed = (inputs[index] ?? '').trim().split(/\s+/)
    return Array.from({ length: size }, (_, at) => (at === size - 1 ? typed.slice(at).join(' ') : (typed[at] ?? '')))
  })

/** 단어마다 쓴 답을 조각마다 하나로 잇는다. 채점은 늘 이 모양으로 한다. */
export function toPartInputs(inputs: string[], parts: string[]): string[] {
  let from = 0
  return parts.map((part) => {
    const size = wordsOf(part).length
    const typed = inputs.slice(from, from + size).map((input) => input.trim())
    from += size
    return typed.filter(Boolean).join(' ')
  })
}

/** 채점하기 전의 답. 표현은 MaterialExpression.id로 가리킨다. */
export interface StoryDraft {
  inputs: Record<string, string[]>
  /** 답이 단어마다인지, 조각마다인지 (D29) */
  byWord?: boolean
  /** 한국어 뜻을 연 표현. 힌트를 쓴 것으로 남는다 (W4). */
  meaning: string[]
  /** 첫 글자를 연 표현 */
  letter: string[]
  /** 정답을 본 표현. 무엇을 써도 "원문과 다름"이 된다 (D39). */
  revealed: string[]
}

export const EMPTY_DRAFT: StoryDraft = { inputs: {}, meaning: [], letter: [], revealed: [] }

/** 쓰던 답을 지금 방식의 칸으로 옮긴다. */
export function draftInputs({ inputs, byWord = false }: StoryDraft, { id, parts }: MaterialExpression, wanted: boolean) {
  const mine = inputs[id] ?? []
  if (byWord === wanted) return mine
  return wanted ? toWordInputs(mine, parts) : toPartInputs(mine, parts)
}
