import { addDays } from '@/lib/domain/dates'
import { metExpressions } from '@/lib/domain/picking'
import { storiesOf, storyItems } from '@/lib/domain/story'
import type {
  DateString,
  MaterialExpression,
  MaterialFile,
  PickBatch,
  StudyLogFile,
  UsageNote,
  VocabFile,
  VocabWord,
  WordSentence,
  WordStatus,
} from '@/lib/domain/types'

/** 상태를 바꾼다. "이미 앎"이면 복습에서 빠지고, 되돌리면 그날 배운 것으로 1일부터 시작한다 (F2). */
export function withStatus(word: VocabWord, status: WordStatus, date: DateString): VocabWord {
  if (status === 'known') {
    const { learnedAt: _learnedAt, review: _review, ...rest } = word
    return { ...rest, status }
  }
  // 이미 배우는 중이면 배운 날과 복습 간격을 지킨다.
  if (word.status === 'learning' && word.review) return word
  return { ...word, status, learnedAt: date, review: { interval: 1, due: addDays(date, 1) } }
}

export const changeStatus = (vocab: VocabFile, wordId: string, status: WordStatus, date: DateString): VocabFile => ({
  ...vocab,
  words: vocab.words.map((word) => (word.wordId === wordId ? withStatus(word, status, date) : word)),
})

export interface ReturnedWord {
  item: MaterialExpression
  /** 전에 배운 문장. 단어장에 없으면 없다. */
  before?: WordSentence
  /** 전에 마지막으로 풀었을 때 "원문과 다름"이었는지 */
  missed: boolean
}

/** 이 부분에서 다시 만난 표현. 전에 "원문과 다름"이었던 것이 맨 위다 (W8). */
export function returnedWords(
  material: MaterialFile,
  fileName: string,
  part: string,
  vocab: VocabFile,
  { records }: StudyLogFile,
): ReturnedWord[] {
  return metExpressions(material)
    .filter((item) => item.part === part)
    .map((item) => {
      const mine = records.filter(({ wordId }) => wordId === item.wordId)
      // 이번 이야기에서 푼 기록은 "전에"가 아니다.
      const solvedHere = material.stories.some(({ done, items }) => done && items?.includes(item.id))
      const last = mine.at(solvedHere ? -2 : -1)
      const word = vocab.words.find(({ wordId }) => wordId === item.wordId)
      const before = word?.sentences.find(
        ({ source }) => source?.file !== fileName || source?.sentence !== item.sentence,
      )
      return { item, before, missed: last?.result === 'different' }
    })
    .sort((a, b) => Number(b.missed) - Number(a.missed))
}

/** 단어장의 문장이 자료의 어느 표현에서 왔는지 */
export const expressionOf = (
  material: MaterialFile,
  wordId: string,
  source: WordSentence['source'],
): MaterialExpression | undefined =>
  material.expressions.find((item) => item.wordId === wordId && item.sentence === source?.sentence)

/** 이 묶음의 이야기에 나오지만 아직 자세한 설명이 없는 표현 (D30) */
export const withoutUsage = (material: MaterialFile, batch: PickBatch): MaterialExpression[] =>
  storiesOf(material, batch)
    .flatMap((story) => storyItems(material, story))
    .filter(({ usage }) => !usage)

export const batchOf = (material: MaterialFile, id: string): PickBatch | undefined =>
  material.batches.find(({ items, met }) => items.includes(id) || met?.includes(id))

/** 설명을 자료와 단어장의 그 문장에 넣는다. 복습할 때 다시 묻지 않는다 (D30). */
export function withUsage(
  now: { material: MaterialFile; vocab: VocabFile },
  fileName: string,
  notes: Map<string, UsageNote>,
): { material: MaterialFile; vocab: VocabFile } {
  const expressions = now.material.expressions.map((item) => {
    const usage = notes.get(item.id)
    return usage ? { ...item, usage } : item
  })
  const usageOf = (wordId: string, { source }: WordSentence) =>
    source?.file === fileName
      ? expressions.find((item) => item.wordId === wordId && item.sentence === source.sentence && notes.has(item.id))?.usage
      : undefined
  return {
    material: { ...now.material, expressions },
    vocab: {
      ...now.vocab,
      words: now.vocab.words.map((word) => ({
        ...word,
        sentences: word.sentences.map((sentence) => {
          const usage = usageOf(word.wordId, sentence)
          return usage ? { ...sentence, usage } : sentence
        }),
      })),
    },
  }
}
