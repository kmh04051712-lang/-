import { hasForm, wordKey } from '@/lib/domain/match'
import { splitSentences } from '@/lib/domain/sentences'
import { labelSpeakers } from '@/lib/domain/speakers'
import { batchPhase, isUnfinished } from '@/lib/domain/story'
import {
  FILE_VERSION,
  type DateString,
  type MaterialExpression,
  type MaterialFile,
  type MaterialSentence,
  type PickBatch,
  type PickChoice,
  type VocabFile,
  type VocabWord,
  type WordSentence,
} from '@/lib/domain/types'
import { withStatus } from '@/lib/domain/words'

/** 한 번에 고르는 표현 수 (W1) */
export const BATCH_SIZE = 10

/** AI의 답에서 검사를 통과한 표현. 번호와 부분은 자료에 넣을 때 붙는다. */
export type ExtractedExpression = Omit<MaterialExpression, 'id' | 'part'>

export interface Extraction {
  /** 문장 번호 → 해석 */
  translations: Map<number, string>
  /** 문장 번호 → AI가 답한 화자. 붙여 넣은 글만 (D32) */
  speakers?: Map<number, string>
  expressions: ExtractedExpression[]
}

/** 표현을 뽑기 전에 저장하는 글 자료 (I4) */
export function textMaterial(text: string, title: string, addedAt: DateString): MaterialFile {
  return {
    version: FILE_VERSION,
    source: { kind: 'text', title, addedAt },
    parts: [{ no: '1', status: 'transcribed' }],
    sentences: splitSentences(text).map((sentence, index) => ({ id: index + 1, text: sentence, clear: true })),
    expressions: [],
    batches: [],
    stories: [],
  }
}

/** 이 글에 나오는 단어장의 표현. 요청에 함께 보내 같은 뜻인지 묻는다 (X4). */
export const wordsInText = ({ words }: VocabFile, sentences: MaterialSentence[]): VocabWord[] =>
  words.filter((word) => sentences.some(({ text }) => hasForm(text, [word.text, ...word.forms])))

/** 아직 보여주지 않은 후보. 배우는 중인 표현을 다시 만난 것(wordId가 있음)은 고르지 않고 바로 이야기에서 푼다 (D22). */
export function remainingItems({ expressions, batches }: MaterialFile, part: string): string[] {
  const shown = new Set(batches.flatMap(({ items }) => items))
  return expressions.filter((item) => item.part === part && !item.wordId && !shown.has(item.id)).map(({ id }) => id)
}

/** 다음 10개를 꺼낸다. AI를 부르지 않는다 (D3). */
export function addBatch(material: MaterialFile, part: string): MaterialFile {
  const items = remainingItems(material, part).slice(0, BATCH_SIZE)
  return { ...material, batches: [...material.batches, { part, items, choices: {} }] }
}

/** 퀴즈에 쓰는 문장. 구간 밖과 끊긴 대화는 뺀다 (V4). */
export const quizSentences = ({ sentences }: MaterialFile): MaterialSentence[] => sentences.filter(({ skip }) => !skip)

/** 한 부분의 문장. 부분이 하나인 자료의 문장에는 부분 번호가 없다. */
export const partSentences = ({ sentences, parts }: MaterialFile, no: string): MaterialSentence[] =>
  sentences.filter(({ part }) => (part ?? parts[0].no) === no)

const withTranslations = (sentences: MaterialSentence[], translations: Map<number, string>) =>
  sentences.map((sentence) => {
    const ko = translations.get(sentence.id)
    return ko === undefined ? sentence : { ...sentence, ko }
  })

const withSpeakers = (sentences: MaterialSentence[], speakers: Map<number, string>) => {
  const labels = labelSpeakers(sentences.map(({ id }) => speakers.get(id)))
  return sentences.map((sentence, index) => (labels[index] ? { ...sentence, speaker: labels[index] } : sentence))
}

/** 뽑은 결과를 자료에 더하고 첫 10개를 꺼낸다. */
export function addExtraction(material: MaterialFile, part: string, { translations, speakers, expressions }: Extraction) {
  const translated = withTranslations(material.sentences, translations)
  const others = material.expressions.filter((item) => item.part !== part)
  const last = Math.max(0, ...others.map(({ id }) => Number(id.slice(1)) || 0))
  return addBatch(
    {
      ...material,
      parts: material.parts.map((item) => (item.no === part ? { ...item, status: 'done' as const } : item)),
      sentences: material.source.kind === 'text' && speakers ? withSpeakers(translated, speakers) : translated,
      expressions: [...others, ...expressions.map((item, index) => ({ id: `x${last + index + 1}`, part, ...item }))],
      batches: material.batches.filter((batch) => batch.part !== part),
    },
    part,
  )
}

/**
 * "이 대화도 포함하기"로 더 뽑은 표현을 넣는다 (V6). 이미 고른 것은 그대로 둔다.
 * 아직 하나도 고르지 않았으면 이야기 순서로 다시 10개를 꺼낸다.
 */
export function addMoreExpressions(material: MaterialFile, part: string, { translations, expressions }: Extraction) {
  const key = ({ text, meaning }: { text: string; meaning: string }) => `${wordKey(text)}|${meaning.trim()}`
  const seen = new Set(material.expressions.map(key))
  const last = Math.max(0, ...material.expressions.map(({ id }) => Number(id.slice(1)) || 0))
  const added = expressions
    .filter((item) => !seen.has(key(item)))
    .map((item, index) => ({ id: `x${last + index + 1}`, part, ...item }))
  const next = {
    ...material,
    sentences: withTranslations(material.sentences, translations),
    expressions: [...material.expressions, ...added],
  }
  if (material.batches.some((batch) => batch.part === part && Object.keys(batch.choices).length > 0)) return next
  return addBatch(
    {
      ...next,
      expressions: next.expressions.toSorted((a, b) => a.sentence - b.sentence),
      batches: material.batches.filter((batch) => batch.part !== part),
    },
    part,
  )
}

/** 고르다 멈춘 묶음, 이야기가 남은 묶음 순서로 찾고, 없으면 마지막 묶음. 부분 번호를 주면 그 부분만 본다. */
export function currentBatch(material: MaterialFile, no?: string): PickBatch | undefined {
  const mine = no === undefined ? material.batches : material.batches.filter(({ part }) => part === no)
  return (
    mine.find((batch) => batchPhase(material, batch) === 'pick') ??
    mine.find((batch) => isUnfinished(batchPhase(material, batch))) ??
    mine.at(-1)
  )
}

/** 배우는 중인 표현을 이 자료에서 다시 만난 것 */
export function metExpressions({ expressions, batches }: MaterialFile): MaterialExpression[] {
  const shown = new Set(batches.flatMap(({ items }) => items))
  return expressions.filter((item) => item.wordId && !shown.has(item.id))
}

function wordSentence(
  { sentences }: MaterialFile,
  fileName: string,
  item: MaterialExpression,
  seenAt: DateString,
): WordSentence {
  const sentence = sentences.find(({ id }) => id === item.sentence)
  return {
    text: sentence?.text ?? '',
    ko: sentence?.ko ?? '',
    seenAt,
    source: { file: fileName, sentence: item.sentence, ...(sentence?.time ? { time: sentence.time } : {}) },
    parts: item.parts,
    ...(item.koParts ? { koParts: item.koParts } : {}),
    reason: item.reason,
    formNote: item.formNote,
    // 고르기 전에 설명을 만들어 두었으면 단어장에도 넣는다 (D30).
    ...(item.usage ? { usage: item.usage } : {}),
  }
}

/** 같은 자료의 같은 문장은 두 번 넣지 않는다. */
function withSentence(word: VocabWord, sentence: WordSentence): VocabWord {
  const exists = word.sentences.some(
    ({ source }) => source?.file === sentence.source?.file && source?.sentence === sentence.source?.sentence,
  )
  return exists ? word : { ...word, sentences: [...word.sentences, sentence] }
}

/** 다시 만난 표현의 새 문장을 단어장에 잇는다. 복습 간격은 바꾸지 않는다 (X4, W8). 여러 번 해도 결과가 같다. */
export function linkMet(vocab: VocabFile, fileName: string, material: MaterialFile, date: DateString): VocabFile {
  const met = metExpressions(material)
  return {
    ...vocab,
    words: vocab.words.map((word) =>
      met
        .filter(({ wordId }) => wordId === word.wordId)
        .reduce((now, item) => withSentence(now, wordSentence(material, fileName, item, date)), word),
    ),
  }
}

/** figure out → figure-out-1. 같은 표현의 다른 뜻이 있으면 다음 번호 */
export function nextWordId(text: string, words: VocabWord[]): string {
  const slug = wordKey(text).replace(/'/g, '').replace(/ /g, '-')
  const used = words.map(({ wordId }) => (wordId.startsWith(`${slug}-`) ? Number(wordId.slice(slug.length + 1)) : 0))
  return `${slug}-${Math.max(0, ...used.filter(Number.isInteger)) + 1}`
}

const sameMeaning = (word: VocabWord, item: MaterialExpression) =>
  wordKey(word.text) === wordKey(item.text) && word.meaning.trim() === item.meaning.trim()

/** "배우기"나 "이미 알아요"를 누른 결과를 자료와 단어장에 넣는다 (W1). */
export function choose(
  now: { vocab: VocabFile; material: MaterialFile },
  fileName: string,
  id: string,
  choice: PickChoice,
  date: DateString,
): { vocab: VocabFile; material: MaterialFile } {
  const item = now.material.expressions.find((expression) => expression.id === id)
  if (!item) return now
  const { words } = now.vocab
  const found = words.find(({ wordId }) => wordId === item.wordId) ?? words.find((word) => sameMeaning(word, item))
  const word: VocabWord = found ?? {
    wordId: item.wordId ?? nextWordId(item.text, words),
    text: item.text,
    kind: item.kind,
    meaning: item.meaning,
    status: 'known',
    forms: item.forms,
    sentences: [],
  }
  const next = withSentence(withStatus(word, choice === 'known' ? 'known' : 'learning', date), wordSentence(now.material, fileName, item, date))

  return {
    vocab: { ...now.vocab, words: found ? words.map((other) => (other === found ? next : other)) : [...words, next] },
    material: {
      ...now.material,
      expressions: now.material.expressions.map((other) =>
        other === item ? { ...item, wordId: next.wordId } : other,
      ),
      batches: now.material.batches.map((batch) =>
        batch.items.includes(id) ? { ...batch, choices: { ...batch.choices, [id]: choice } } : batch,
      ),
    },
  }
}
