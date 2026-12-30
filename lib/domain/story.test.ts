import { describe, expect, it } from 'vitest'
import { addBatch, choose, currentBatch } from '@/lib/domain/picking'
import { acceptAnswer, answerStory, batchPhase, buildStories, canCompare, pendingMet, startStories, storiesOf, toSegments, type StudyState } from '@/lib/domain/story'
import type { MaterialExpression, MaterialFile, PickChoice } from '@/lib/domain/types'

type Item = [sentence: number, parts: string[], choice?: PickChoice, wordId?: string]

/** texts의 문장으로 자료를 만들고, 표현을 한 묶음으로 넣는다. */
function make(texts: string[], items: Item[], skipped: number[] = []): MaterialFile {
  const expressions: MaterialExpression[] = items.map(([sentence, parts, , wordId], index) => ({
    id: `x${index + 1}`, part: '1', wordId: wordId ?? `w-${index + 1}`, text: parts.join(' '), kind: 'phrasal',
    meaning: 'm', sentence, parts, forms: [], formNote: '', reason: '',
  }))
  return {
    version: 1,
    source: { kind: 'text', title: 't', addedAt: '2026-12-30' },
    parts: [{ no: '1', status: 'done' }],
    sentences: texts.map((text, index) => ({
      id: index + 1, text, clear: true, ...(skipped.includes(index + 1) ? { skip: 'cut' as const } : {}),
    })),
    expressions,
    batches: [{
      part: '1',
      items: expressions.map(({ id }) => id),
      choices: Object.fromEntries(items.map(([, , choice], index) => [`x${index + 1}`, choice ?? 'learn'])),
    }],
    stories: [],
  }
}
const lines = (count: number) => Array.from({ length: count }, (_, index) => `Line ${index + 1} has alpha beta.`)
const shapes = (material: MaterialFile) =>
  buildStories(material, material.batches[0]).map(({ sentences, items }) => [sentences, items])

describe('대목 묶기 (W2)', () => {
  it('앞뒤 2문장씩 묶고, 겹치면 잇고, 떨어지면 나눈다', () => {
    expect(shapes(make(lines(20), [[5, ['alpha']], [9, ['alpha']], [15, ['beta']]]))).toEqual([
      [[3, 4, 5, 6, 7, 8, 9, 10, 11], ['x1', 'x2']],
      [[13, 14, 15, 16, 17], ['x3']],
    ])
    // 7과 8은 맞닿기만 하고 겹치지 않는다.
    expect(shapes(make(lines(20), [[5, ['alpha']], [10, ['alpha']]]))).toHaveLength(2)
  })

  it('글의 처음과 끝, 한 문장짜리 글', () => {
    expect(shapes(make(lines(6), [[1, ['alpha']], [6, ['alpha']]]))).toEqual([[[1, 2, 3], ['x1']], [[4, 5, 6], ['x2']]])
    expect(shapes(make(lines(1), [[1, ['alpha']]]))).toEqual([[[1], ['x1']]])
  })

  it('퀴즈에서 뺀 문장 앞에서 멈춘다', () => {
    expect(shapes(make(lines(9), [[4, ['alpha']], [7, ['alpha']]], [3, 6]))).toEqual([
      [[4, 5], ['x1']],
      [[7, 8, 9], ['x2']],
    ])
  })

  it('"이미 알아요"는 빈칸이 되지 않고, 순서는 원문을 따른다', () => {
    expect(shapes(make(lines(5), [[4, ['alpha']], [2, ['beta']], [2, ['alpha']], [3, ['alpha'], 'known']]))).toEqual([
      [[1, 2, 3, 4, 5], ['x3', 'x2', 'x1']],
    ])
  })

  it('빈칸이 겹치는 표현은 다음 대목에서 푼다 (D27)', () => {
    const material = make(['It turned out that he left.'], [[1, ['turned out']], [1, ['turned out that']], [1, ['left']]])
    expect(shapes(material)).toEqual([[[1], ['x1', 'x3']], [[1], ['x2']]])
  })

  it('같은 표현이 두 번 나오면 처음 문장에서만 푼다 (D27)', () => {
    expect(shapes(make(lines(4), [[3, ['alpha'], 'learn', 'a-1'], [1, ['alpha'], 'learn', 'a-1']]))).toEqual([
      [[1, 2, 3], ['x2']],
    ])
  })
})

it('떨어진 구동사는 칸이 둘이다', () => {
  const material = make(["We'll figure something out, he said."], [[1, ['figure', 'out']], [1, ['said']]])
  const text = toSegments(material.sentences[0], material.expressions).map((item) =>
    typeof item === 'string' ? item : `[${item.item.id}.${item.part}:${item.text}]`,
  )
  expect(text.join('')).toBe("We'll [x1.0:figure] something [x1.1:out], he [x2.0:said].")
})

describe('풀고 기록하기 (W3, W4)', () => {
  const start = (material: MaterialFile): StudyState => ({
    material: startStories(material, material.batches[0]),
    vocab: {
      version: 1,
      words: material.expressions.map(({ wordId, text, meaning }) => ({
        wordId: wordId!, text, meaning, status: 'learning', learnedAt: '2026-12-20', forms: [], sentences: [],
        review: { interval: 1, due: '2026-12-21' },
      })),
    },
    studyLog: { version: 1, records: [] },
  })
  const phase = ({ material }: StudyState) => batchPhase(material, material.batches[0])

  it('고르기, 풀기, 끝의 순서로 간다', () => {
    const material = make(lines(20), [[5, ['alpha']], [15, ['alpha', 'beta']]])
    const picking = { ...material, batches: [{ ...material.batches[0], choices: { x1: 'learn' as const } }] }
    expect(batchPhase(picking, picking.batches[0])).toBe('pick')
    expect(batchPhase(material, material.batches[0])).toBe('ready')

    let now = start(material)
    expect(phase(now)).toBe('story')
    expect(startStories(now.material, now.material.batches[0])).toBe(now.material)
    now = answerStory(now, 'x1', { inputs: { x1: ['Alpha '] }, hinted: [] }, '2026-12-30')
    expect(phase(now)).toBe('story')
    now = answerStory(now, 'x2', { inputs: { x2: ['alpha', ''] }, hinted: ['x2'] }, '2026-12-30')
    expect(phase(now)).toBe('done')

    expect(storiesOf(now.material, now.material.batches[0]).map(({ answers }) => answers)).toEqual([
      { 'w-1': { input: 'Alpha', result: 'correct', date: '2026-12-30' } },
      { 'w-2': { input: 'alpha', result: 'different', date: '2026-12-30' } },
    ])
    expect(now.studyLog.records).toEqual([
      { date: '2026-12-30', wordId: 'w-1', quiz: 'story', result: 'correct', hint: false },
      { date: '2026-12-30', wordId: 'w-2', quiz: 'story', result: 'different', hint: true },
    ])
    expect(now.vocab.words.map(({ review }) => review?.due)).toEqual(['2026-12-31', '2026-12-31'])
  })

  it('이미 푼 대목은 다시 채점하지 않고, 기록만 저장된 뒤 다시 불러도 겹치지 않는다', () => {
    const before = start(make(lines(3), [[2, ['alpha']]]))
    const input = { inputs: { x1: ['alpha'] }, hinted: [] }
    const after = answerStory(before, 'x1', input, '2026-12-30')
    expect(answerStory(after, 'x1', input, '2026-12-30')).toBe(after)
    const again = answerStory({ ...after, material: before.material }, 'x1', input, '2026-12-30')
    expect(again.studyLog.records).toHaveLength(1)
    expect(again.vocab).toEqual(after.vocab)
  })

  it('전에 푼 표현의 복습 간격과 "이미 앎"은 바꾸지 않는다', () => {
    const now = start(make(lines(3), [[1, ['alpha']], [2, ['beta']]]))
    now.vocab.words[0].review = { interval: 7, due: '2027-01-05' }
    now.vocab.words[1] = { ...now.vocab.words[1], status: 'known', review: undefined }
    now.studyLog.records.push({ date: '2026-12-25', wordId: 'w-1', quiz: 'review', result: 'correct', hint: false })
    const { vocab } = answerStory(now, 'x1', { inputs: {}, hinted: [] }, '2026-12-30')
    expect(vocab.words).toEqual(now.vocab.words)
  })

  it('모두 "이미 알아요"면 풀 것이 없고, 다음 묶음의 대목과 섞이지 않는다', () => {
    const known = make(lines(3), [[1, ['alpha'], 'known']])
    expect(batchPhase(known, known.batches[0])).toBe('known')

    const two = make(lines(9), [[2, ['alpha'], 'learn', 'a-1'], [8, ['alpha'], 'learn', 'a-1']])
    two.batches = [
      { part: '1', items: ['x1'], choices: { x1: 'learn' } },
      { part: '1', items: ['x2'], choices: { x2: 'learn' } },
    ]
    const first = startStories(two, two.batches[0])
    expect(storiesOf(first, two.batches[1])).toEqual([])
    const solved = answerStory({ ...start(two), material: first }, 'x1', { inputs: {}, hinted: [] }, '2026-12-30').material
    expect(currentBatch(solved)?.items).toEqual(['x2'])
  })
})

describe('다시 만난 표현과 뜻이 다른 표현 (D22)', () => {
  /** x1부터 count개는 고르는 표현, 나머지는 전에 배운 표현 */
  const withMet = (items: Item[], count: number, texts = lines(60)): MaterialFile => {
    const material = make(texts, items)
    const batch = material.batches[0]
    return { ...material, batches: [{ ...batch, items: batch.items.slice(0, count) }] }
  }
  const vocabOf = (material: MaterialFile, due = '2027-01-05') => ({
    version: 1,
    words: material.expressions.map(({ wordId, text, meaning }) => ({
      wordId: wordId!, text, meaning, status: 'learning' as const, forms: [], sentences: [], review: { interval: 7 as const, due },
    })),
  })

  it('고르지 않아도 이야기에 들어가 10개를 넘을 수 있다', () => {
    const items = Array.from({ length: 13 }, (_, index): Item => [index * 4 + 1, ['alpha']])
    const material = withMet(items, 10)
    const started = startStories(material, material.batches[0])
    const stories = storiesOf(started, started.batches[0])
    expect(stories.reduce((sum, { blanks }) => sum + blanks.length, 0)).toBe(13)
    expect(started.batches[0]).toMatchObject({ items: { length: 10 }, met: ['x11', 'x12', 'x13'] })
    expect(pendingMet(started, '1')).toEqual([])
  })

  it('새로 고를 것이 없거나 모두 "이미 알아요"여도 다시 만난 표현은 푼다', () => {
    const none = withMet([[2, ['alpha']]], 0)
    expect(batchPhase(none, none.batches[0])).toBe('ready')
    const started = startStories(none, none.batches[0])
    expect(batchPhase(started, started.batches[0])).toBe('story')
    const known = withMet([[2, ['alpha'], 'known'], [9, ['beta']]], 1)
    expect(buildStories(known, known.batches[0]).map(({ items }) => items)).toEqual([['x2']])
  })

  it('다음 묶음에서 또 내지 않고, 나중에 생긴 것은 새 묶음에서 푼다', () => {
    const material = withMet([[2, ['alpha']], [9, ['beta']]], 1)
    const started = startStories(material, material.batches[0])
    const next = addBatch(started, '1')
    expect(batchPhase(next, next.batches[1])).toBe('known')
    const later = { ...next, expressions: [...next.expressions, { ...next.expressions[1], id: 'x9', wordId: 'w-9', sentence: 20 }] }
    expect(batchPhase(later, later.batches[1])).toBe('ready')
  })

  it('다시 만난 표현을 풀면 기록은 남고 복습 간격은 그대로다', () => {
    const material = withMet([[2, ['alpha']]], 0)
    const vocab = vocabOf(material)
    const old = { date: '2026-12-25', wordId: 'w-1', quiz: 'story' as const, result: 'correct' as const, hint: false }
    const now = answerStory(
      { material: startStories(material, material.batches[0]), vocab, studyLog: { version: 1, records: [old] } },
      'x1', { inputs: { x1: ['alpha'] }, hinted: [] }, '2026-12-30',
    )
    expect(now.studyLog.records).toHaveLength(2)
    expect(now.vocab).toEqual(vocab)
  })

  it('철자가 같아도 뜻이 다르면 번호와 복습 날짜가 따로다', () => {
    const base = make(lines(20), [[2, ['alpha']], [12, ['alpha']]])
    let material: MaterialFile = {
      ...base,
      expressions: base.expressions.map(({ wordId: _none, ...item }, index) => ({ ...item, meaning: ['첫째 뜻', '둘째 뜻'][index] })),
      batches: [{ part: '1', items: ['x1', 'x2'], choices: {} }],
    }
    let vocab: StudyState['vocab'] = { version: 1, words: [] }
    for (const id of ['x1', 'x2']) ({ material, vocab } = choose({ material, vocab }, 'f.json', id, 'learn', '2026-12-28'))
    expect(vocab.words.map(({ wordId }) => wordId)).toEqual(['alpha-1', 'alpha-2'])

    const started = startStories(material, material.batches[0])
    expect(started.stories.map(({ blanks }) => blanks)).toEqual([['alpha-1'], ['alpha-2']])
    const input = { inputs: { x2: ['alpha'] }, hinted: [] }
    const now = answerStory({ material: started, vocab, studyLog: { version: 1, records: [] } }, 'x2', input, '2026-12-30')
    expect(now.vocab.words.map(({ review }) => review?.due)).toEqual(['2026-12-29', '2026-12-31'])
    expect(now.studyLog.records.map(({ wordId }) => wordId)).toEqual(['alpha-2'])
  })
})

it('정답을 본 표현은 똑같이 써도 오답이고, 정답으로 처리할 수 없다 (D39)', () => {
  const made = make(lines(3), [[1, ['alpha']], [2, ['beta']]])
  const material = startStories(made, made.batches[0])
  const now: StudyState = { material, vocab: { version: 1, words: [] }, studyLog: { version: 1, records: [] } }
  const solved = answerStory(now, 'x1', { inputs: { x1: ['alpha'], x2: ['beta'] }, hinted: ['x1'], revealed: ['x1'] }, '2026-12-30')
  const { answers } = solved.material.stories[0]
  expect(answers).toEqual({
    'w-1': { input: 'alpha', result: 'different', date: '2026-12-30', revealed: true },
    'w-2': { input: 'beta', result: 'correct', date: '2026-12-30' },
  })
  expect(solved.studyLog.records.map(({ result, hint }) => [result, hint])).toEqual([['different', true], ['correct', false]])
  expect(canCompare(answers['w-1'])).toBe(false)
  expect(acceptAnswer(solved, 'x1', true).studyLog).toBe(solved.studyLog)
})
