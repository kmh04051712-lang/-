import { addDays } from '@/lib/domain/dates'
import { gradeAnswer, joinInputs } from '@/lib/domain/grade'
import { locateParts, type TextRange } from '@/lib/domain/match'
import type {
  DateString,
  MaterialExpression,
  MaterialFile,
  MaterialSentence,
  PickBatch,
  Story,
  StoryAnswer,
  StudyLogFile,
  StudyRecord,
  VocabFile,
} from '@/lib/domain/types'

/** 표현 문장의 앞뒤로 보여줄 문장 수 (W2) */
const AROUND = 2

/** 대목의 빈칸에 들어갈 표현. 원문 순서다. */
export function storyItems({ expressions }: MaterialFile, { items, blanks, sentences }: Story): MaterialExpression[] {
  const found = items
    ? items.map((id) => expressions.find((item) => item.id === id))
    : blanks.map((word) => expressions.find((item) => item.wordId === word && sentences.includes(item.sentence)))
  return found.filter((item) => item !== undefined)
}

/** "차이 보기"로 묻거나 오타로 처리할 수 있는지. 비운 칸은 견줄 답이 없고, 정답을 봤으면 오답이다 (W5, D28, D39). */
export const canCompare = ({ result, input, revealed }: StoryAnswer): boolean =>
  result === 'different' && input.trim() !== '' && !revealed

/** 이 표현을 푼 대목과 내 답. 아직 풀지 않았으면 없다. */
export function solvedStory(material: MaterialFile, id: string): { story: Story; answer: StoryAnswer } | undefined {
  const story = material.stories.find((item) => item.done && storyItems(material, item).some((other) => other.id === id))
  const answer = story?.answers[material.expressions.find((item) => item.id === id)?.wordId ?? '']
  return story && answer ? { story, answer } : undefined
}

/** "차이 보기" 설명을 넣는다 (D5). */
export function withDiffNote(material: MaterialFile, id: string, note: string): MaterialFile {
  const found = solvedStory(material, id)
  const wordId = material.expressions.find((item) => item.id === id)?.wordId
  if (!found || !wordId) return material
  const answers = { ...found.story.answers, [wordId]: { ...found.answer, diffNote: note } }
  return { ...material, stories: material.stories.map((item) => (item === found.story ? { ...item, answers } : item)) }
}

/** 한 묶음에서 만든 대목 */
export const storiesOf = (material: MaterialFile, batch: PickBatch): Story[] =>
  material.stories.filter((story) => {
    const items = storyItems(material, story)
    return items.length > 0 && items.every(({ id }) => batch.items.includes(id) || batch.met?.includes(id))
  })

/** 배우는 중인 표현을 이 부분에서 다시 만났는데 아직 이야기에 넣지 않은 것 (D22) */
export function pendingMet({ expressions, batches }: MaterialFile, part: string): MaterialExpression[] {
  const used = new Set(batches.flatMap(({ items, met }) => [...items, ...(met ?? [])]))
  return expressions.filter((item) => item.part === part && item.wordId && !used.has(item.id))
}

/** 이 묶음에서 함께 풀 다시 만난 표현. 이야기를 시작하기 전에는 그 부분에 남은 것 모두다. */
export const metOf = (material: MaterialFile, { met, part }: PickBatch): string[] =>
  met ?? pendingMet(material, part).map(({ id }) => id)

interface Placed {
  item: MaterialExpression
  /** sentences에서의 순서 */
  at: number
  ranges: TextRange[]
}

/** "배우기"를 누른 표현과 다시 만난 표현을 원문 순서로. 같은 표현은 처음 나온 문장에서만 푼다. */
function placeLearned(material: MaterialFile, batch: PickBatch): Placed[] {
  const { sentences, expressions } = material
  const asked = new Set([...batch.items.filter((id) => batch.choices[id] === 'learn'), ...metOf(material, batch)])
  const seen = new Set<string>()
  return expressions
    .filter(({ id, wordId }) => wordId && asked.has(id))
    .flatMap((item) => {
      const at = sentences.findIndex(({ id }) => id === item.sentence)
      const ranges = at < 0 ? null : locateParts(sentences[at].text, item.parts)
      return ranges ? [{ item, at, ranges }] : []
    })
    .sort((a, b) => a.at - b.at || a.ranges[0].start - b.ranges[0].start)
    .filter(({ item }) => !seen.has(item.wordId!) && seen.add(item.wordId!))
}

const overlaps = (a: Placed, b: Placed) =>
  a.at === b.at && a.ranges.some((x) => b.ranges.some((y) => x.start < y.end && y.start < x.end))

/** 앞뒤 2문장까지. 퀴즈에서 뺀 문장 앞에서 멈춘다. */
export function around(sentences: MaterialSentence[], at: number): [number, number] {
  let from = at
  let to = at
  while (from > 0 && at - from < AROUND && !sentences[from - 1].skip) from -= 1
  while (to < sentences.length - 1 && to - at < AROUND && !sentences[to + 1].skip) to += 1
  return [from, to]
}

/** 배울 표현이 나온 문장의 앞뒤를 묶고, 겹치면 잇는다 (W2). */
export function buildStories(material: MaterialFile, batch: PickBatch): Story[] {
  // 한 문장에서 빈칸이 겹치는 표현은 함께 풀 수 없어 다음 대목으로 미룬다 (D27).
  const layers: Placed[][] = []
  for (const placed of placeLearned(material, batch)) {
    const free = layers.find((layer) => !layer.some((other) => overlaps(other, placed)))
    if (free) free.push(placed)
    else layers.push([placed])
  }

  const groups = layers.flatMap((layer) => {
    const merged: { from: number; to: number; items: MaterialExpression[] }[] = []
    for (const { item, at } of layer) {
      const [from, to] = around(material.sentences, at)
      const last = merged.at(-1)
      if (last && from <= last.to) {
        last.to = Math.max(last.to, to)
        last.items.push(item)
      } else merged.push({ from, to, items: [item] })
    }
    return merged
  })
  return groups
    .sort((a, b) => a.from - b.from)
    .map(({ from, to, items }) => ({
      sentences: material.sentences.slice(from, to + 1).map(({ id }) => id),
      blanks: items.map(({ wordId }) => wordId!),
      items: items.map(({ id }) => id),
      answers: {},
      done: false,
    }))
}

/**
 * 묶음이 어디까지 왔는지.
 * pick: 고르는 중, ready: 다 골라 이야기를 풀 차례, story: 푸는 중, done: 다 풂, known: 풀 빈칸이 없음
 */
export type BatchPhase = 'pick' | 'ready' | 'story' | 'done' | 'known'

export function batchPhase(material: MaterialFile, batch: PickBatch): BatchPhase {
  if (batch.items.some((id) => !(id in batch.choices))) return 'pick'
  const stories = storiesOf(material, batch)
  if (stories.length > 0) return stories.every(({ done }) => done) ? 'done' : 'story'
  return placeLearned(material, batch).length > 0 ? 'ready' : 'known'
}

export const isUnfinished = (phase: BatchPhase): boolean => phase === 'pick' || phase === 'ready' || phase === 'story'

/** 대목을 만들어 자료에 넣는다. 이미 만들었으면 그대로다. */
export function startStories(material: MaterialFile, batch: PickBatch): MaterialFile {
  if (batchPhase(material, batch) !== 'ready') return material
  const met = metOf(material, batch)
  return {
    ...material,
    batches: material.batches.map((item) => (item === batch && met.length > 0 ? { ...item, met } : item)),
    stories: [...material.stories, ...buildStories(material, batch)],
  }
}

/** 문장을 글과 빈칸으로 나눈다. 빈칸은 그 표현과, 그 표현의 몇 번째 칸인지다. */
export type Segment = string | { item: MaterialExpression; part: number; text: string }

export function toSegments({ id, text }: MaterialSentence, items: MaterialExpression[]): Segment[] {
  const blanks = items
    .filter(({ sentence }) => sentence === id)
    .flatMap((item) => (locateParts(text, item.parts) ?? []).map((range, part) => ({ item, part, ...range })))
    .sort((a, b) => a.start - b.start)
  const segments: Segment[] = []
  let from = 0
  for (const { item, part, start, end } of blanks) {
    if (start > from) segments.push(text.slice(from, start))
    segments.push({ item, part, text: text.slice(start, end) })
    from = end
  }
  if (from < text.length) segments.push(text.slice(from))
  return segments
}

export interface StoryInput {
  /** 표현(MaterialExpression.id)마다 칸의 순서대로 */
  inputs: Record<string, string[]>
  /** 힌트를 본 표현 */
  hinted: string[]
  /** 정답을 본 표현 (D39) */
  revealed?: string[]
}

export interface StudyState {
  material: MaterialFile
  vocab: VocabFile
  studyLog: StudyLogFile
}

/**
 * 대목 하나를 채점해 자료, 학습기록, 첫 복습일에 넣는다 (W3).
 * 저장하다 끊겨 다시 불러도 기록이 두 번 남지 않는다.
 */
export function answerStory(now: StudyState, first: string, { inputs, hinted, revealed = [] }: StoryInput, date: DateString): StudyState {
  const story = now.material.stories.find((item) => !item.done && storyItems(now.material, item)[0]?.id === first)
  if (!story) return now

  const answers: Record<string, StoryAnswer> = {}
  const records: StudyRecord[] = []
  for (const item of storyItems(now.material, story)) {
    const mine = inputs[item.id] ?? []
    const seen = revealed.includes(item.id)
    const result = seen ? 'different' : gradeAnswer(mine, item)
    answers[item.wordId!] = { input: joinInputs(mine), result, date, ...(seen ? { revealed: true } : {}) }
    records.push({ date, wordId: item.wordId!, quiz: 'story', result, hint: seen || hinted.includes(item.id) })
  }

  const { records: old } = now.studyLog
  const known = new Set(old.map((record) => JSON.stringify(record)))
  const solved = new Set(old.map(({ wordId }) => wordId))
  return {
    material: {
      ...now.material,
      stories: now.material.stories.map((item) => (item === story ? { ...story, answers, done: true } : item)),
    },
    studyLog: { ...now.studyLog, records: [...old, ...records.filter((record) => !known.has(JSON.stringify(record)))] },
    vocab: {
      ...now.vocab,
      // 첫 복습은 처음 푼 날의 다음 날이다. 전에 푼 적이 있으면 간격을 바꾸지 않는다 (R4, W8).
      words: now.vocab.words.map((word) =>
        word.wordId in answers && word.status === 'learning' && !solved.has(word.wordId)
          ? { ...word, review: { interval: 1 as const, due: addDays(date, 1) } }
          : word,
      ),
    },
  }
}

/**
 * 오타로 "원문과 다름"이 된 답을 정답으로 처리하거나 되돌린다 (D33). 학습기록의 결과도 함께 바꾼다.
 * 복습 날짜는 처음 푼 날로 정하므로 바뀌지 않는다. id는 MaterialExpression.id다.
 */
export function acceptAnswer(
  { material, studyLog }: Pick<StudyState, 'material' | 'studyLog'>,
  id: string,
  accept: boolean,
): Pick<StudyState, 'material' | 'studyLog'> {
  const found = solvedStory(material, id)
  const wordId = material.expressions.find((item) => item.id === id)?.wordId
  if (!found || !wordId || (accept ? !canCompare(found.answer) : !found.answer.accepted)) return { material, studyLog }

  const { accepted: _accepted, ...rest } = found.answer
  const answer: StoryAnswer = accept ? { ...rest, result: 'correct', accepted: true } : { ...rest, result: 'different' }
  const at = studyLog.records.findLastIndex(
    (record) =>
      record.wordId === wordId &&
      record.quiz === 'story' &&
      record.result === found.answer.result &&
      (!rest.date || record.date === rest.date),
  )
  return {
    material: {
      ...material,
      stories: material.stories.map((item) =>
        item === found.story ? { ...item, answers: { ...item.answers, [wordId]: answer } } : item,
      ),
    },
    studyLog: {
      ...studyLog,
      records: studyLog.records.map((record, index) => (index === at ? { ...record, result: answer.result } : record)),
    },
  }
}
