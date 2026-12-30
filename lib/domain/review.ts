import { addDays, daysBetween } from '@/lib/domain/dates'
import { gradeAnswer, joinInputs } from '@/lib/domain/grade'
import { locateParts } from '@/lib/domain/match'
import { castOf } from '@/lib/domain/speakers'
import { around, canCompare, storyItems, type StoryInput } from '@/lib/domain/story'
import type {
  AnswerResult,
  DateString,
  MaterialExpression,
  MaterialFile,
  MaterialSentence,
  ReviewAnswer,
  ReviewFile,
  ReviewInterval,
  StudyLogFile,
  StudyRecord,
  VocabFile,
  VocabWord,
  WordSentence,
} from '@/lib/domain/types'
import { expressionOf } from '@/lib/domain/words'

export const REVIEW_BATCH_SIZE = 10
export const INTERVALS: readonly ReviewInterval[] = [1, 3, 7, 14, 30]

/** 미리 맞힌 표현은 적어도 이만큼 뒤로 미룬다 (D36). */
const EARLY_DELAY: ReviewInterval = 7

/**
 * 복습 결과로 다음 복습일을 정한다. 예정일이 아니라 푼 날부터 센다 (R4).
 * due가 푼 날보다 뒤면 미리 복습한 것이다. 힌트 없이 맞히면 1주일 이상 뒤로 미루고, 틀리면 1일부터 다시,
 * 그 밖에는 그대로 둔다. 미리 풀어서는 1주일보다 긴 간격으로 늘지 않고, 날짜가 당겨지지도 않는다 (D36).
 */
export function nextReview(
  interval: ReviewInterval,
  { result, hint }: Pick<ReviewAnswer, 'result' | 'hint'>,
  date: DateString,
  due?: DateString,
): NonNullable<VocabWord['review']> {
  if (due && due > date && result !== 'different') {
    if (result === 'form' || hint) return { interval, due }
    const delay = interval > EARLY_DELAY ? interval : EARLY_DELAY
    const later = addDays(date, delay)
    return { interval: delay, due: later > due ? later : due }
  }
  const longer = INTERVALS[Math.min(INTERVALS.indexOf(interval) + 1, INTERVALS.length - 1)]
  const next = result === 'different' ? 1 : result === 'correct' && !hint ? longer : interval
  return { interval: next, due: addDays(date, next) }
}

/** 복습 문제를 낼 문장. 처음 배운 문장이고, 빈칸을 찾을 수 없으면 그다음 문장이다 (D17). */
export const reviewSentence = ({ sentences }: VocabWord): WordSentence | undefined =>
  sentences.find(({ text, parts }) => locateParts(text, parts))

/** 복습할 수 있는 표현. 복습일이 앞선 것이 앞이다. */
const reviewable = ({ words }: VocabFile): VocabWord[] =>
  words
    .filter((word) => word.status === 'learning' && word.review && reviewSentence(word))
    .sort((a, b) => (a.review!.due < b.review!.due ? -1 : a.review!.due > b.review!.due ? 1 : 0))

/** 오늘 복습할 표현. 예정일이 가장 많이 지난 것이 앞이다 (R2). */
export const dueWords = (vocab: VocabFile, date: DateString): VocabWord[] =>
  reviewable(vocab).filter(({ review }) => review!.due <= date)

/** 미리 복습할 수 있는 표현. 복습일이 가까운 것이 앞이고, 오늘 이미 복습한 것은 맨 뒤다 (D36). */
export function earlyWords(vocab: VocabFile, { records }: StudyLogFile, date: DateString): VocabWord[] {
  const today = new Set(records.filter((record) => record.quiz === 'review' && record.date === date).map(({ wordId }) => wordId))
  const words = reviewable(vocab).filter(({ review }) => review!.due > date)
  return [...words.filter(({ wordId }) => !today.has(wordId)), ...words.filter(({ wordId }) => today.has(wordId))]
}

/** 오늘 뒤의 가장 가까운 복습일과 그날의 표현 수. 배우는 중인 표현이 없으면 없다. */
export function nextReviewDay({ words }: VocabFile, date: DateString): { date: DateString; count: number } | undefined {
  const days = words
    .filter((word) => word.status === 'learning' && reviewSentence(word))
    .flatMap(({ review }) => (review && review.due > date ? [review.due] : []))
    .sort()
  return days.length > 0 ? { date: days[0], count: days.filter((day) => day === days[0]).length } : undefined
}

/**
 * 마지막으로 복습한 지 며칠인지. 복습한 적이 없으면 배운 지 며칠인지다 (D38).
 * 지금 묶음에서 푼 것은 세지 않아, 채점한 뒤에도 풀기 전과 같은 값이 나온다.
 */
export function sinceReview(
  { vocab, studyLog: { records }, review }: Pick<ReviewState, 'vocab' | 'studyLog' | 'review'>,
  wordId: string,
  date: DateString,
): { kind: 'reviewed' | 'learned'; days: number } | undefined {
  const before = review?.logFrom === undefined ? records.filter((record) => !review || record.date < review.startedAt) : records.slice(0, review.logFrom)
  const last = before.filter((record) => record.wordId === wordId && record.quiz === 'review').map((record) => record.date).sort().at(-1)
  if (last) return { kind: 'reviewed', days: daysBetween(last, date) }
  const learned = vocab.words.find((word) => word.wordId === wordId)?.learnedAt
  return learned ? { kind: 'learned', days: daysBetween(learned, date) } : undefined
}

/** 복습할 대목 하나. 표현의 id는 표현 번호(wordId)다. */
export interface ReviewPassage {
  items: MaterialExpression[]
  sentences: MaterialSentence[]
  cast: string[]
  /** 표현마다 자료 파일과 그 안의 임시 번호. 자료 파일이 없으면 비어 있다 (D17). */
  origins: Record<string, { file: string; id: string }>
}

type Materials = { fileName: string; material: MaterialFile }[]

/** 자료 파일이 없을 때의, 단어장의 문장 하나짜리 대목 (R5) */
function alone(word: VocabWord, sentence: WordSentence): ReviewPassage {
  const { wordId, text, kind = 'word', meaning, forms } = word
  const { parts, koParts, formNote, reason, usage } = sentence
  return {
    items: [{ id: wordId, wordId, part: '', text, kind, meaning, forms, sentence: 1, parts, koParts, formNote, reason, usage }],
    sentences: [{ id: 1, text: sentence.text, ko: sentence.ko, clear: true }],
    cast: [],
    origins: {},
  }
}

/** 묶음의 표현을 배운 대목으로 모은다. 예정일이 가장 많이 지난 표현이 있는 대목이 앞이다 (R3, D19). */
export function reviewPassages(
  { items, answers }: ReviewFile,
  { words }: VocabFile,
  materials: Materials,
): ReviewPassage[] {
  const passages = new Map<string, ReviewPassage>()
  for (const wordId of items) {
    const word = words.find((other) => other.wordId === wordId)
    const sentence = word && reviewSentence(word)
    // 그사이 "이미 앎"으로 바꿨거나 단어장에서 사라진 표현은 묻지 않는다.
    if (!sentence || (word.status !== 'learning' && !(wordId in answers))) continue

    const file = sentence.source?.file ?? ''
    const material = materials.find(({ fileName }) => fileName === file)?.material
    const found = material && expressionOf(material, wordId, sentence.source)
    const at = material && found ? material.sentences.findIndex(({ id }) => id === found.sentence) : -1
    if (!material || !found || at < 0) {
      passages.set(`word/${wordId}`, alone(word, sentence))
      continue
    }

    const story = material.stories.find((other) => storyItems(material, other).some(({ id }) => id === found.id))
    const key = story ? `${file}/${material.stories.indexOf(story)}` : `${file}/${found.id}`
    const [from, to] = around(material.sentences, at)
    const sentences = story
      ? material.sentences.filter(({ id }) => story.sentences.includes(id))
      : material.sentences.slice(from, to + 1)
    const usage = [sentence.usage, found.usage].find((note) => note?.partners) ?? sentence.usage ?? found.usage
    const item: MaterialExpression = { ...found, id: wordId, meaning: word.meaning, usage }
    const passage = passages.get(key) ?? { items: [], sentences, cast: castOf(material, sentences[0]), origins: {} }
    const order = (other: MaterialExpression) => story?.blanks.indexOf(other.id) ?? 0
    passages.set(key, {
      ...passage,
      items: [...passage.items, item].sort((a, b) => order(a) - order(b)),
      origins: { ...passage.origins, [wordId]: { file, id: found.id } },
    })
  }
  return [...passages.values()]
}

/** 아직 답하지 않은 첫 대목과, 그 대목에서 답하지 않은 표현 (R7) */
export function currentPassage(passages: ReviewPassage[], { answers }: ReviewFile): ReviewPassage | undefined {
  const passage = passages.find(({ items }) => items.some(({ id }) => !(id in answers)))
  return passage && { ...passage, items: passage.items.filter(({ id }) => !(id in answers)) }
}

export interface ReviewState {
  vocab: VocabFile
  studyLog: StudyLogFile
  review: ReviewFile | null
  materials: Materials
}

/** 풀다 멈춘 묶음. 남은 문제가 없으면 없다. */
export const openReview = ({ review, vocab, materials }: Omit<ReviewState, 'studyLog'>): ReviewFile | undefined =>
  review && !review.done && currentPassage(reviewPassages(review, vocab, materials), review) ? review : undefined

/** 두 목록을 하나씩 번갈아 섞는다. 한쪽이 끝나면 나머지를 잇는다. */
const mix = <T>(a: T[], b: T[]): T[] =>
  Array.from({ length: Math.max(a.length, b.length) }, (_, index) => [...a.slice(index, index + 1), ...b.slice(index, index + 1)]).flat()

/**
 * 새 묶음을 시작한다. 때가 된 것이 10개보다 적으면 미리 복습할 것으로 채운다 (D36).
 * 오늘 풀다 멈춘 묶음은 그대로 잇는다 (D16). 날이 바뀌었으면 남은 문제를 오늘 복습할 표현과 섞어 새로 만든다 (D34).
 */
export function startReview(now: ReviewState, version: number, date: DateString): ReviewFile | undefined {
  const open = openReview(now)
  if (open?.startedAt === date) return open
  const left = new Set(open?.items.filter((id) => !(id in open.answers)))
  const due = dueWords(now.vocab, date)
  const mixed = mix(
    due.filter(({ wordId }) => left.has(wordId)),
    due.filter(({ wordId }) => !left.has(wordId)),
  )
  const words = [...mixed, ...earlyWords(now.vocab, now.studyLog, date)].slice(0, REVIEW_BATCH_SIZE)
  if (words.length === 0) return undefined
  return {
    version,
    startedAt: date,
    items: words.map(({ wordId }) => wordId),
    intervals: Object.fromEntries(words.map(({ wordId, review }) => [wordId, review!.interval])),
    dues: Object.fromEntries(words.map(({ wordId, review }) => [wordId, review!.due])),
    logFrom: now.studyLog.records.length,
    answers: {},
    done: false,
  }
}

const baseOf = ({ intervals }: ReviewFile, word: VocabWord): ReviewInterval =>
  intervals?.[word.wordId] ?? word.review?.interval ?? 1

/**
 * 대목 하나를 채점해 복습 묶음, 학습기록, 다음 복습일에 넣는다.
 * 간격은 묶음을 시작할 때 적어 둔 값에서 정하므로, 저장하다 끊겨 다시 불러도 두 번 늘지 않는다.
 */
export function answerReview(
  now: ReviewState & { review: ReviewFile },
  items: MaterialExpression[],
  { inputs, hinted, revealed = [] }: StoryInput,
  date: DateString,
): Pick<ReviewState, 'vocab' | 'studyLog'> & { review: ReviewFile } {
  const { review, vocab, studyLog, materials } = now
  const asked = items.filter(({ id }) => review.items.includes(id) && !(id in review.answers))
  const mine = Object.fromEntries(
    asked.map((item): [string, ReviewAnswer] => {
      const seen = revealed.includes(item.id)
      return [
        item.id,
        {
          input: joinInputs(inputs[item.id] ?? []),
          result: seen ? 'different' : gradeAnswer(inputs[item.id] ?? [], item),
          hint: seen || hinted.includes(item.id),
          date,
          ...(seen ? { revealed: true } : {}),
        },
      ]
    }),
  )
  const records: StudyRecord[] = Object.entries(mine).map(([wordId, { result, hint }]) => ({
    date,
    wordId,
    quiz: 'review',
    result,
    hint,
    ...((review.dues?.[wordId] ?? date) > date ? { early: true } : {}),
  }))
  // 저장하다 끊긴 이 묶음의 기록은 새 것으로 바꾼다. 하루에 두 번 복습한 앞 묶음의 기록은 남긴다.
  const from = review.logFrom ?? studyLog.records.length
  const kept = studyLog.records.filter((old, index) => index < from || old.quiz !== 'review' || !(old.wordId in mine))
  const answered = { ...review, answers: { ...review.answers, ...mine } }
  const next = {
    ...vocab,
    words: vocab.words.map((word) =>
      word.wordId in mine && word.status === 'learning'
        ? { ...word, review: nextReview(baseOf(review, word), mine[word.wordId], date, review.dues?.[word.wordId]) }
        : word,
    ),
  }
  return {
    vocab: next,
    studyLog: { ...studyLog, records: [...kept, ...records] },
    review: { ...answered, done: !currentPassage(reviewPassages(answered, next, materials), answered) },
  }
}

/** 오타인 답을 정답으로 처리하거나 되돌린다. 복습은 결과로 간격을 정하므로 다음 복습일도 다시 정한다 (D33). */
export function acceptReview(
  now: Pick<ReviewState, 'vocab' | 'studyLog'> & { review: ReviewFile },
  wordId: string,
  accept: boolean,
): Pick<ReviewState, 'vocab' | 'studyLog'> & { review: ReviewFile } {
  const { review, vocab, studyLog } = now
  const old = review.answers[wordId]
  if (!old?.date || (accept ? !canCompare(old) : !old.accepted)) return now
  const { accepted: _accepted, ...rest } = old
  const date = old.date
  const answer: ReviewAnswer = accept ? { ...rest, result: 'correct', accepted: true } : { ...rest, result: 'different' }
  const at = studyLog.records.findLastIndex(
    (record) =>
      record.wordId === wordId && record.quiz === 'review' && record.date === date && record.result === old.result,
  )
  return {
    review: { ...review, answers: { ...review.answers, [wordId]: answer } },
    studyLog: {
      ...studyLog,
      records: studyLog.records.map((record, index) => (index === at ? { ...record, result: answer.result } : record)),
    },
    vocab: {
      ...vocab,
      words: vocab.words.map((word) => {
        if (word.wordId !== wordId || word.status !== 'learning') return word
        const base = review.intervals?.[wordId]
        const due = review.dues?.[wordId]
        // 그 뒤에 다른 이유로 날짜가 바뀌었으면 건드리지 않는다.
        if (!base || word.review?.due !== nextReview(base, old, date, due).due) return word
        return { ...word, review: nextReview(base, answer, date, due) }
      }),
    },
  }
}

/** 이 문장에 같은 답을 썼을 때 저장한 "차이 보기" 설명 (D14) */
export const savedDiff = (word: VocabWord | undefined, input: string): string | undefined =>
  word && reviewSentence(word)?.diffs?.find((diff) => diff.input === input)?.note

export function withReviewDiff(vocab: VocabFile, wordId: string, input: string, note: string): VocabFile {
  return {
    ...vocab,
    words: vocab.words.map((word) => {
      if (word.wordId !== wordId || savedDiff(word, input)) return word
      const target = reviewSentence(word)
      return {
        ...word,
        sentences: word.sentences.map((sentence) =>
          sentence === target ? { ...sentence, diffs: [...(sentence.diffs ?? []), { input, note }] } : sentence,
        ),
      }
    }),
  }
}

export function reviewSummary({ answers }: ReviewFile): Record<AnswerResult, number> {
  const count = (wanted: AnswerResult) => Object.values(answers).filter(({ result }) => result === wanted).length
  return { correct: count('correct'), form: count('form'), different: count('different') }
}
