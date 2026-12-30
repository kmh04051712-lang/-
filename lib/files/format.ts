import {
  FILE_VERSION,
  type MaterialFile,
  type ReviewFile,
  type SettingsFile,
  type StudyLogFile,
  type VocabFile,
} from '@/lib/domain/types'

export type Parsed<T> = { ok: true; value: T } | { ok: false; reason: string }

/** 틀린 곳이 있으면 설명을, 없으면 null을 돌려준다. */
type Check = (value: unknown, at: string) => string | null

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

const text: Check = (value, at) => (typeof value === 'string' ? null : `${at}: 글자가 아니에요`)
const flag: Check = (value, at) => (typeof value === 'boolean' ? null : `${at}: true나 false가 아니에요`)
const whole: Check = (value, at) => (Number.isInteger(value) ? null : `${at}: 정수가 아니에요`)
const date: Check = (value, at) =>
  typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) ? null : `${at}: 2026-12-29 같은 날짜가 아니에요`

const oneOf =
  (...options: (string | number)[]): Check =>
  (value, at) =>
    options.includes(value as string) ? null : `${at}: ${options.join(', ')} 중 하나가 아니에요`

const maybe =
  (check: Check): Check =>
  (value, at) =>
    value === undefined ? null : check(value, at)

const list =
  (check: Check): Check =>
  (value, at) => {
    if (!Array.isArray(value)) return `${at}: 목록이 아니에요`
    for (const [index, item] of value.entries()) {
      const problem = check(item, `${at}[${index}]`)
      if (problem) return problem
    }
    return null
  }

const map =
  (check: Check): Check =>
  (value, at) => {
    if (!isRecord(value)) return `${at}: 묶음이 아니에요`
    for (const [key, item] of Object.entries(value)) {
      const problem = check(item, `${at}.${key}`)
      if (problem) return problem
    }
    return null
  }

const shape =
  (fields: Record<string, Check>): Check =>
  (value, at) => {
    if (!isRecord(value)) return `${at || '파일'}: 묶음이 아니에요`
    for (const [key, check] of Object.entries(fields)) {
      const problem = check(value[key], at ? `${at}.${key}` : key)
      if (problem) return problem
    }
    return null
  }

const result = oneOf('correct', 'form', 'different')
const range = shape({ from: text, to: text })

const usage = shape({
  feeling: text,
  when: text,
  example: text,
  exampleKo: maybe(text),
  compare: maybe(shape({ word: text, note: text })),
  partners: maybe(list(shape({ en: text, ko: text }))),
  here: text,
  awkward: maybe(shape({ text, note: text, better: text })),
})

const material = shape({
  source: shape({ kind: oneOf('text', 'video'), title: text, addedAt: date, url: maybe(text) }),
  range: maybe(range),
  read: maybe(range),
  parts: list(
    shape({
      no: text,
      from: maybe(text),
      to: maybe(text),
      topic: maybe(text),
      splitBy: maybe(oneOf('range', 'topic', 'sentence')),
      status: oneOf('waiting', 'transcribed', 'done', 'failed'),
      carried: maybe(list(shape({ text, speaker: maybe(text), time: text, clear: flag }))),
      copyrightBlocks: maybe(whole),
    }),
  ),
  cuts: maybe(
    list(
      shape({
        side: oneOf('start', 'end'),
        start: maybe(text),
        startKnown: flag,
        end: maybe(text),
        endKnown: flag,
        excluded: range,
        summary: text,
      }),
    ),
  ),
  sentences: list(
    shape({
      id: whole,
      part: maybe(text),
      text,
      speaker: maybe(text),
      ko: maybe(text),
      clear: flag,
      skip: maybe(oneOf('outside', 'cut')),
      time: maybe(text),
    }),
  ),
  expressions: list(
    shape({
      id: text,
      part: text,
      wordId: maybe(text),
      text,
      kind: oneOf('word', 'phrasal', 'idiom'),
      meaning: text,
      sentence: whole,
      parts: list(text),
      koParts: maybe(list(text)),
      forms: list(text),
      formNote: text,
      reason: text,
      usage: maybe(usage),
    }),
  ),
  batches: list(shape({ part: text, items: list(text), choices: map(oneOf('learn', 'known')), met: maybe(list(text)) })),
  stories: list(
    shape({
      sentences: list(whole),
      blanks: list(text),
      items: maybe(list(text)),
      answers: map(shape({ input: text, result, diffNote: maybe(text), date: maybe(date), accepted: maybe(flag), revealed: maybe(flag) })),
      done: flag,
    }),
  ),
})

const vocab = shape({
  words: list(
    shape({
      wordId: text,
      text,
      kind: maybe(oneOf('word', 'phrasal', 'idiom')),
      meaning: text,
      status: oneOf('learning', 'known'),
      learnedAt: maybe(date),
      forms: list(text),
      sentences: list(
        shape({
          text,
          ko: text,
          seenAt: date,
          source: maybe(shape({ file: text, sentence: whole, time: maybe(text) })),
          parts: list(text),
          koParts: maybe(list(text)),
          reason: text,
          formNote: text,
          usage: maybe(usage),
          diffs: maybe(list(shape({ input: text, note: text }))),
        }),
      ),
      review: maybe(shape({ interval: oneOf(1, 3, 7, 14, 30), due: date })),
    }),
  ),
})

const studyLog = shape({
  records: list(shape({ date, wordId: text, quiz: oneOf('story', 'review'), result, hint: flag, early: maybe(flag) })),
})

const settings = shape({
  level: oneOf('A2', 'B1', 'B2', 'C1'),
  model: text,
  memeLevel: oneOf('none', 'mild', 'spicy'),
  wordBlanks: maybe(flag),
  showKo: maybe(flag),
})

const review = shape({
  startedAt: date,
  items: list(text),
  intervals: maybe(map(oneOf(1, 3, 7, 14, 30))),
  dues: maybe(map(date)),
  logFrom: maybe(whole),
  answers: map(shape({ input: text, result, hint: flag, date: maybe(date), accepted: maybe(flag), revealed: maybe(flag) })),
  done: flag,
})

/** 모르는 항목은 버리지 않고 그대로 둔다. 다시 저장해도 남는다. */
function parser<T>(check: Check) {
  return (json: string): Parsed<T> => {
    let data: unknown
    try {
      data = JSON.parse(json)
    } catch {
      return { ok: false, reason: 'JSON 형식이 깨져서 읽을 수 없어요.' }
    }
    if (!isRecord(data) || !Number.isInteger(data.version)) {
      return { ok: false, reason: '표현노트의 파일 형식이 아니에요.' }
    }
    if ((data.version as number) > FILE_VERSION) {
      return { ok: false, reason: '더 새로운 버전의 표현노트에서 만든 파일이에요.' }
    }
    const problem = check(data, '')
    return problem
      ? { ok: false, reason: `형식이 맞지 않아서 읽을 수 없어요. (${problem})` }
      : { ok: true, value: data as T }
  }
}

export const parseMaterial = parser<MaterialFile>(material)
export const parseVocab = parser<VocabFile>(vocab)
export const parseStudyLog = parser<StudyLogFile>(studyLog)
export const parseSettings = parser<SettingsFile>(settings)
export const parseReview = parser<ReviewFile>(review)

export const toJson = (value: { version: number }): string => `${JSON.stringify(value, null, 2)}\n`
