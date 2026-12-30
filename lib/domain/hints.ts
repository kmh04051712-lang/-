import { wordsOf, type StoryDraft } from '@/lib/domain/blanks'
import type { TextRange } from '@/lib/domain/match'
import type { MaterialExpression } from '@/lib/domain/types'

/** 연 힌트의 수. 뜻, 첫 글자, 정답 순서로 연다 (W4, D39). */
export type HintStage = 0 | 1 | 2 | 3

export const hintStage = ({ meaning, letter, revealed }: StoryDraft, id: string): HintStage =>
  revealed.includes(id) ? 3 : letter.includes(id) ? 2 : meaning.includes(id) ? 1 : 0

/** 다음 힌트를 하나 연다. */
export function openHint(draft: StoryDraft, id: string): StoryDraft {
  const stage = hintStage(draft, id)
  if (stage === 3) return draft
  const key = (['meaning', 'letter', 'revealed'] as const)[stage]
  return { ...draft, [key]: [...draft[key], id] }
}

/** 단축키로 힌트를 연다. 정답은 다른 키로만, 첫 글자까지 연 뒤에 열린다 (D40). */
export const openHintByKey = (draft: StoryDraft, id: string, answer: boolean): StoryDraft =>
  (hintStage(draft, id) === 2) === answer ? openHint(draft, id) : draft

/** 단어마다의 첫 글자. "f… o…" */
export const firstLetters = (text: string): string =>
  wordsOf(text)
    .map((word) => `${word[0]}…`)
    .join(' ')

/** 해석에서 조각들이 있는 곳. 없거나 여러 번 나와 어디인지 알 수 없으면 null (D39). */
export function locateKo(ko: string, parts: string[] = []): TextRange[] | null {
  const ranges: TextRange[] = []
  for (const part of parts) {
    const start = part ? ko.indexOf(part) : -1
    if (start < 0 || ko.indexOf(part, start + 1) >= 0) return null
    ranges.push({ start, end: start + part.length })
  }
  ranges.sort((a, b) => a.start - b.start)
  const overlaps = ranges.some(({ start }, index) => index > 0 && start < ranges[index - 1].end)
  return ranges.length > 0 && !overlaps ? ranges : null
}

export interface KoSegment {
  text: string
  /** 색을 칠할 표현. MaterialExpression.id */
  id?: string
}

/**
 * 해석을 색칠할 곳에서 나눈다. items는 뜻을 연 표현이다.
 * 색칠할 곳을 모르거나 앞의 표현과 겹치면 unmarked에 넣고, 화면에서는 뜻을 따로 보여준다.
 */
export function markKo(ko: string, items: Pick<MaterialExpression, 'id' | 'koParts'>[]): { segments: KoSegment[]; unmarked: string[] } {
  const marks: (TextRange & { id: string })[] = []
  const unmarked: string[] = []
  for (const { id, koParts } of items) {
    const ranges = locateKo(ko, koParts)
    if (!ranges || ranges.some((a) => marks.some((b) => a.start < b.end && b.start < a.end))) unmarked.push(id)
    else marks.push(...ranges.map((range) => ({ ...range, id })))
  }
  const segments: KoSegment[] = []
  let from = 0
  for (const { id, start, end } of marks.sort((a, b) => a.start - b.start)) {
    if (start > from) segments.push({ text: ko.slice(from, start) })
    segments.push({ id, text: ko.slice(start, end) })
    from = end
  }
  if (from < ko.length) segments.push({ text: ko.slice(from) })
  return { segments, unmarked }
}
