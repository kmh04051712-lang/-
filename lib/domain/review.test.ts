import { describe, expect, it, vi } from 'vitest'
import { addDays } from '@/lib/domain/dates'
import {
  acceptReview,
  answerReview,
  currentPassage,
  dueWords,
  earlyWords,
  INTERVALS,
  nextReview,
  nextReviewDay,
  openReview,
  reviewPassages,
  sinceReview,
  startReview,
  type ReviewState,
} from '@/lib/domain/review'
import type { MaterialFile, ReviewFile, ReviewInterval, VocabWord } from '@/lib/domain/types'
import { FakeDirectory } from '@/lib/files/fake-folder'
import { NotebookFolder } from '@/lib/files/folder'
import { parseReview, parseVocab, toJson } from '@/lib/files/format'
import { explainReview, saveReviewAnswers, saveReviewStart } from '@/lib/files/intake'
import { readNotebook } from '@/lib/files/notebook'
import { NotebookStore } from '@/lib/files/store'

const DAY = '2027-01-10'
const FILE = '2027-01-01_t.json'

const word = (n: number, due: string, change: Partial<VocabWord> = {}, interval: ReviewInterval = 1): VocabWord => ({
  wordId: `word${n}-1`, text: `word${n}`, kind: 'word', meaning: `뜻${n}`, status: 'learning', learnedAt: '2027-01-01', forms: [`word${n}`, `word${n}s`],
  sentences: [{ text: `Here is word${n}.`, ko: `해석 ${n}`, seenAt: '2027-01-01', source: { file: FILE, sentence: n }, parts: [`word${n}`], reason: '이유', formNote: '형태' }],
  review: { interval, due }, ...change,
})

/** 문장마다 표현이 하나. stories는 대목마다의 표현 번호들이다. */
const material = (stories: number[][]): MaterialFile => {
  const numbers = stories.flat().sort((a, b) => a - b)
  return {
    version: 1, source: { kind: 'text', title: 't', addedAt: '2027-01-01' }, parts: [{ no: '1', status: 'done' }],
    sentences: Array.from({ length: Math.max(...numbers) + 1 }, (_, i) => ({ id: i + 1, text: `Here is word${i + 1}.`, ko: `해석 ${i + 1}`, clear: true })),
    expressions: numbers.map((n) => ({ id: `x${n}`, part: '1', wordId: `word${n}-1`, text: `word${n}`, kind: 'word', meaning: `뜻${n}`, sentence: n, parts: [`word${n}`], forms: [`word${n}`, `word${n}s`], formNote: '형태', reason: '이유' })),
    batches: [{ part: '1', items: numbers.map((n) => `x${n}`), choices: {} }],
    stories: stories.map((items) => ({ sentences: items, blanks: items.map((n) => `word${n}-1`), items: items.map((n) => `x${n}`), answers: {}, done: true })),
  }
}

const state = (words: VocabWord[], stories?: number[][]): ReviewState => ({
  vocab: { version: 1, words }, studyLog: { version: 1, records: [] }, review: null,
  materials: stories ? [{ fileName: FILE, material: material(stories) }] : [],
})
const begin = (now: ReviewState): ReviewState & { review: ReviewFile } => ({ ...now, review: startReview(now, 1, DAY)! })
/** 지금 대목을 푼다. 표현 번호마다의 답이고, 없으면 맞는 답을 쓴다. */
function solve(now: ReviewState & { review: ReviewFile }, typed: Record<string, string> = {}, hinted: string[] = []) {
  const { items } = currentPassage(reviewPassages(now.review, now.vocab, now.materials), now.review)!
  const inputs = Object.fromEntries(items.map(({ id, parts }) => [id, id in typed ? [typed[id]] : parts]))
  return { ...now, ...answerReview(now, items, { inputs, hinted }, DAY) }
}
const ids = (passages: { items: { id: string }[] }[]) => passages.map(({ items }) => items.map(({ id }) => id))

describe('마지막 복습부터 지난 날 (D38)', () => {
  const record = (date: string, change = {}) => ({ date, wordId: 'word1-1', quiz: 'review' as const, result: 'correct' as const, hint: false, ...change })
  const at = (records: ReturnType<typeof record>[], date = DAY) => {
    const now = { ...state([word(1, DAY)], [[1]]), studyLog: { version: 1, records } }
    return { now: begin(now), since: sinceReview(begin(now), 'word1-1', date) }
  }

  it('가장 늦은 복습부터 세고, 이야기와 다른 표현의 기록은 세지 않는다', () => {
    const records = [record('2027-01-07'), record('2027-01-03'), record('2027-01-09', { quiz: 'story' }), record('2027-01-09', { wordId: 'word2-1' })]
    expect(at(records).since).toEqual({ kind: 'reviewed', days: 3 })
    expect(at([record(DAY)]).since).toEqual({ kind: 'reviewed', days: 0 })
    expect(at([record('2026-12-31')]).since).toEqual({ kind: 'reviewed', days: 10 })
  })

  it('복습한 적이 없으면 배운 날부터 센다', () => {
    expect(at([]).since).toEqual({ kind: 'learned', days: 9 })
    expect(sinceReview(state([word(1, DAY, { learnedAt: undefined })]), 'word1-1', DAY)).toBeUndefined()
  })

  it('채점한 뒤에도 풀기 전과 같다', () => {
    const { now } = at([record('2027-01-07')])
    const solved = solve(now)
    expect(solved.studyLog.records).toHaveLength(2)
    expect(sinceReview(solved, 'word1-1', DAY)).toEqual({ kind: 'reviewed', days: 3 })
    const { logFrom: _, ...old } = solved.review
    expect(sinceReview({ ...solved, review: old }, 'word1-1', DAY)).toEqual({ kind: 'reviewed', days: 3 })
  })
})

describe('복습 간격 (R4)', () => {
  const longer: Record<ReviewInterval, ReviewInterval> = { 1: 3, 3: 7, 7: 14, 14: 30, 30: 30 }
  const cases = INTERVALS.flatMap((interval) => [
    { interval, name: '힌트 없이 맞음', answer: { result: 'correct' as const, hint: false }, next: longer[interval] },
    { interval, name: '힌트를 보고 맞음', answer: { result: 'correct' as const, hint: true }, next: interval },
    { interval, name: '형태만 확인', answer: { result: 'form' as const, hint: false }, next: interval },
    { interval, name: '원문과 다름', answer: { result: 'different' as const, hint: false }, next: 1 },
  ])
  it.each(cases)('$interval일에 $name이면 $next일', ({ interval, answer, next }) => {
    for (const day of ['2026-12-31', '2027-02-27', '2028-02-28']) {
      expect(nextReview(interval, answer, day)).toEqual({ interval: next, due: addDays(day, next) })
    }
  })

  it.each(cases)('늦게 풀어도 푼 날부터 센다: $interval일에 $name', ({ interval, answer, next }) => {
    const now = begin(state([word(1, '2027-01-02', {}, interval)], [[1]]))
    const typed = answer.result === 'correct' ? 'word1' : answer.result === 'form' ? 'word1s' : 'nope'
    const done = solve(now, { 'word1-1': typed }, answer.hint ? ['word1-1'] : [])
    expect(done.vocab.words[0].review).toEqual({ interval: next, due: addDays(DAY, next) })
    expect(done.studyLog.records).toEqual([{ date: DAY, wordId: 'word1-1', quiz: 'review', ...answer }])
  })
})

describe('복습 문제 내기 (R1~R3, R6)', () => {
  it('때가 된 12개를 먼저 내고, 남는 자리는 복습일이 가까운 것, 오늘 푼 것 순서로 채운다 (D36)', () => {
    const words = Array.from({ length: 12 }, (_, i) => word(i + 1, addDays(DAY, -i)))
    let now: ReviewState = state([
      ...words, word(13, addDays(DAY, 1)), word(14, addDays(DAY, 1)), word(15, addDays(DAY, 3)), word(16, '2027-01-02', { status: 'known', review: undefined }),
    ])
    expect(dueWords(now.vocab, DAY)).toHaveLength(12)
    let open = begin(now)
    expect(open.review.items).toEqual([12, 11, 10, 9, 8, 7, 6, 5, 4, 3].map((n) => `word${n}-1`))
    while (!open.review.done) open = solve(open)
    now = open
    expect(dueWords(now.vocab, DAY).map(({ wordId }) => wordId)).toEqual(['word2-1', 'word1-1'])
    open = begin(now)
    expect(open.review.items).toEqual([2, 1, 13, 14, 15, 3, 4, 5, 6, 7].map((n) => `word${n}-1`))
    expect(nextReviewDay(open.vocab, DAY)).toEqual({ date: '2027-01-11', count: 2 })
    while (!open.review.done) open = solve(open)
    expect(open.studyLog.records.filter(({ early }) => early).map(({ wordId }) => wordId).sort()).toEqual(
      [13, 14, 15, 3, 4, 5, 6, 7].map((n) => `word${n}-1`).sort(),
    )
    // 하루에 두 번 복습한 기록이 모두 남는다.
    expect(open.studyLog.records).toHaveLength(20)
    expect(dueWords(open.vocab, DAY)).toEqual([])
    expect(startReview(open, 1, DAY)?.items).toHaveLength(10)
  })

  it('가장 오래 밀린 표현의 대목부터, 같은 대목은 한 번에, 묶음에 있는 것만 빈칸으로 낸다 (D19)', () => {
    const now = begin(
      state([word(1, '2027-01-09'), word(2, '2027-01-08'), word(3, '2027-01-20'), word(5, '2027-01-03'), word(6, '2027-01-10')], [[1, 2, 3], [5, 6]]),
    )
    now.review.items = now.review.items.filter((id) => id !== 'word3-1')
    const passages = reviewPassages(now.review, now.vocab, now.materials)
    expect(ids(passages)).toEqual([['word5-1', 'word6-1'], ['word1-1', 'word2-1']])
    expect(passages[1].sentences.map(({ id }) => id)).toEqual([1, 2, 3])
  })

  it('이야기를 풀지 않은 표현은 앞뒤 문장과 함께 낸다', () => {
    const now = begin(state([word(3, DAY)], [[1, 3, 6]]))
    now.materials[0].material.stories = []
    const [passage] = reviewPassages(now.review, now.vocab, now.materials)
    expect(passage.sentences.map(({ id }) => id)).toEqual([1, 2, 3, 4, 5])
    expect(passage.origins).toEqual({ 'word3-1': { file: FILE, id: 'x3' } })
  })

  it('문제로 낼 문장이 없는 표현은 세지 않는다', () => {
    const now = state([word(1, DAY, { sentences: [] })])
    expect(dueWords(now.vocab, DAY)).toEqual([])
    expect(startReview(now, 1, DAY)).toBeUndefined()
  })
})

describe('미리 복습 (D36)', () => {
  const SOON = addDays(DAY, 1)
  const FAR = addDays(DAY, 25)
  it.each([
    ['맞으면 1주일로', 1, SOON, 'correct', false, 7, addDays(DAY, 7)],
    ['맞으면 1주일로', 3, addDays(DAY, 2), 'correct', false, 7, addDays(DAY, 7)],
    ['1주일보다 길면 그 간격 그대로', 14, SOON, 'correct', false, 14, addDays(DAY, 14)],
    ['긴 간격은 늘지 않고 푼 날부터 센다', 30, FAR, 'correct', false, 30, addDays(DAY, 30)],
    ['힌트를 보고 맞으면 그대로', 3, SOON, 'correct', true, 3, SOON],
    ['형태만 확인이면 그대로', 14, FAR, 'form', false, 14, FAR],
    ['다르면 1일부터', 30, FAR, 'different', false, 1, SOON],
  ] as const)('%s: %i일', (_, interval, due, result, hint, next, date) => {
    expect(nextReview(interval, { result, hint }, DAY, due)).toEqual({ interval: next, due: date })
  })

  it('여러 번 미리 맞혀도 간격은 1주일에 머문다', () => {
    let now: ReviewState = state([word(1, SOON)], [[1]])
    for (let i = 0; i < 5; i += 1) now = solve(begin(now))
    expect(now.vocab.words[0].review).toEqual({ interval: 7, due: addDays(DAY, 7) })
    expect(now.studyLog.records).toHaveLength(5)
    expect(nextReview(7, { result: 'correct', hint: false }, addDays(DAY, 7), addDays(DAY, 7)).interval).toBe(14)
  })

  it('배운 날에도 할 수 있고, "이미 앎"은 나오지 않는다', () => {
    const now = state([word(1, SOON, { learnedAt: DAY }), word(2, SOON, { status: 'known', review: undefined })])
    expect(earlyWords(now.vocab, now.studyLog, DAY).map(({ wordId }) => wordId)).toEqual(['word1-1'])
    expect(begin(now).review.items).toEqual(['word1-1'])
  })

  it('오타를 정답으로 처리해도 미리 복습의 규칙을 따른다', () => {
    const wrong = solve(begin(state([word(1, SOON, {}, 3)], [[1]])), { 'word1-1': 'wrod1' })
    expect(wrong.vocab.words[0].review?.interval).toBe(1)
    const fixed = { ...wrong, ...acceptReview(wrong, 'word1-1', true) }
    expect(fixed.vocab.words[0].review).toEqual({ interval: 7, due: addDays(DAY, 7) })
    expect({ ...fixed, ...acceptReview(fixed, 'word1-1', false) }).toEqual(wrong)
  })
})

describe('이어 하기와 사라진 자료 (R5, R7)', () => {
  const two = () => begin(state([word(1, '2027-01-02'), word(5, '2027-01-03')], [[1], [5]]))

  it('같은 날에는 답이 없는 문제부터 잇는다', () => {
    const now = solve(two())
    expect(now.review.done).toBe(false)
    expect(startReview(now, 1, DAY)).toBe(now.review)
    expect(currentPassage(reviewPassages(now.review, now.vocab, now.materials), now.review)?.items[0].id).toBe('word5-1')
  })

  it('날이 바뀌면 남은 문제와 오늘 복습할 표현을 번갈아 섞는다 (D34)', () => {
    const NEXT = addDays(DAY, 2)
    const words = [1, 2, 3, 4].map((n) => word(n, `2027-01-0${n}`))
    const old = solve(begin(state(words, [[1], [2], [3], [4]])))
    const added = [5, 6, 7, 8, 9, 10, 11, 12].map((n) => word(n, addDays(DAY, n > 6 ? 2 : 1)))
    const now = { ...old, vocab: { ...old.vocab, words: [...old.vocab.words, ...added] } }
    const mixed = startReview(now, 1, NEXT)!
    expect(mixed.items).toEqual([2, 5, 3, 6, 4, 7, 8, 9, 10, 11].map((n) => `word${n}-1`))
    expect(mixed).toMatchObject({ startedAt: NEXT, answers: {}, done: false, logFrom: 1 })
    // 이미 푼 답의 기록은 남는다.
    expect(now.studyLog.records.map(({ wordId }) => wordId)).toEqual(['word1-1'])
    // 오늘 복습할 것이 더 없으면 남은 문제만 순서대로 나오고, 자리는 미리 복습으로 채운다.
    expect(startReview(old, 1, addDays(DAY, 1))?.items).toEqual([2, 3, 4, 1].map((n) => `word${n}-1`))
  })

  it('자료 파일이 없으면 처음 배운 문장 하나로 내고 채점한다 (D17)', () => {
    const second = { ...word(1, DAY).sentences[0], text: 'Another word1 here.' }
    const now = begin(state([word(1, DAY, { sentences: [...word(1, DAY).sentences, second] })]))
    const [passage] = reviewPassages(now.review, now.vocab, now.materials)
    expect(passage.sentences).toEqual([{ id: 1, text: 'Here is word1.', ko: '해석 1', clear: true }])
    expect(passage.origins).toEqual({})
    expect(solve(now).review).toMatchObject({ done: true, answers: { 'word1-1': { result: 'correct' } } })
  })

  it('푸는 중에 "이미 앎"이 되거나 사라진 표현은 묻지 않는다', () => {
    const now = two()
    const known = { ...now, vocab: { ...now.vocab, words: [word(1, DAY, { status: 'known', review: undefined }), now.vocab.words[1]] } }
    expect(solve(known).review.done).toBe(true)
    expect(openReview({ ...now, vocab: { version: 1, words: [] } })).toBeUndefined()
  })
})

describe('저장 (R4, D33)', () => {
  it('저장하다 끊겨 다시 채점해도 간격과 기록이 한 번만 바뀐다', () => {
    const now = begin(state([word(1, DAY, {}, 3)], [[1]]))
    const once = solve(now)
    const again = solve({ ...once, review: now.review })
    expect(again.vocab).toEqual(once.vocab)
    expect(again.studyLog).toEqual(once.studyLog)
    expect(once.vocab.words[0].review?.interval).toBe(7)
  })

  it('오타를 정답으로 처리하면 복습일도 다시 정하고, 되돌리면 처음과 같다', () => {
    const wrong = solve(begin(state([word(1, DAY, {}, 7)], [[1]])), { 'word1-1': 'wrod1' })
    expect(wrong.vocab.words[0].review).toEqual({ interval: 1, due: '2027-01-11' })
    const fixed = { ...wrong, ...acceptReview(wrong, 'word1-1', true) }
    expect(fixed.vocab.words[0].review).toEqual({ interval: 14, due: '2027-01-24' })
    expect(fixed.studyLog.records.map(({ result }) => result)).toEqual(['correct'])
    expect({ ...fixed, ...acceptReview(fixed, 'word1-1', false) }).toEqual(wrong)
  })

  it('파일에 저장하고, 새로 열면 이어지며, 차이 설명은 단어장의 문장에 한 번만 묻는다 (D14)', async () => {
    const disk = new FakeDirectory()
    disk.edit('설정.json', toJson({ version: 1, level: 'B1', model: 'm', memeLevel: 'spicy' } as never))
    disk.edit('단어장.json', toJson({ version: 1, words: [word(1, '2027-01-02'), word(5, '2027-01-03')] } as never))
    const open = async () => {
      const folder = new NotebookFolder(disk.handle)
      return new NotebookStore(folder, await readNotebook(folder), () => {})
    }
    let store = await open()
    await saveReviewStart(store, DAY)
    await saveReviewAnswers(store, ['word1-1'], { inputs: { 'word1-1': ['other'] }, hinted: [] }, DAY)
    // 두 번 눌러도 다음 대목이 채점되지 않는다.
    await saveReviewAnswers(store, ['word1-1'], { inputs: {}, hinted: [] }, DAY)
    expect(parseReview(disk.files.get('복습.json')!.text)).toMatchObject({ ok: true })

    store = await open()
    expect(Object.keys(openReview(store.notebook)!.answers)).toEqual(['word1-1'])
    const events = [
      { event_type: 'step.delta', delta: { type: 'text', text: JSON.stringify({ grammar: 'ok', meaning: '뜻', note: '느낌이 달라요.' }) } },
      { event_type: 'interaction.completed', interaction: { status: 'completed' } },
    ]
    const fetchImpl = vi.fn(async () => new Response(events.map((event) => `data: ${JSON.stringify(event)}\n\n`).join('')))
    const options = { apiKey: 'k', fetchImpl: fetchImpl as typeof fetch, retryDelays: [] }
    await explainReview(store, 'word1-1', options)
    await explainReview(store, 'word1-1', options)
    expect(fetchImpl).toHaveBeenCalledTimes(1)
    const vocab = parseVocab(disk.files.get('단어장.json')!.text)
    expect(vocab.ok && vocab.value.words[0].sentences[0].diffs).toEqual([{ input: 'other', note: '느낌이 달라요.' }])
  })
})

it('복습에서 정답을 보면 똑같이 써도 1일부터 다시 하고, 정답으로 처리할 수 없다 (D39)', () => {
  const now = begin(state([word(1, DAY, {}, 7)], [[1]]))
  const { items } = currentPassage(reviewPassages(now.review, now.vocab, now.materials), now.review)!
  const input = { inputs: { 'word1-1': ['word1'] }, hinted: [], revealed: ['word1-1'] }
  const done = { ...now, ...answerReview(now, items, input, DAY) }
  expect(done.review.answers['word1-1']).toEqual({ input: 'word1', result: 'different', hint: true, date: DAY, revealed: true })
  expect(done.vocab.words[0].review).toEqual({ interval: 1, due: addDays(DAY, 1) })
  expect(acceptReview(done, 'word1-1', true)).toBe(done)
  expect(parseReview(toJson(done.review))).toMatchObject({ ok: true, value: done.review })
})
