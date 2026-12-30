import { describe, expect, it } from 'vitest'
import { extractRequest, parseExtraction } from '@/lib/ai/extract'
import { addExtraction, textMaterial } from '@/lib/domain/picking'
import { VOCAB_WORD } from '@/lib/domain/types.examples'
import type { VocabWord } from '@/lib/domain/types'

const { sentences } = textMaterial("We'll figure something out. It turned out fine. We gave up.", 't', '2026-12-29')
const translations = sentences.map(({ id }) => ({ id, ko: `해석 ${id}` }))
const figure = {
  sentence: 1,
  text: 'figure out',
  kind: 'phrasal',
  parts: ['figure', 'out'],
  forms: ['figured out'],
  meaning: '방법을 찾아내다',
  reason: '이유다.',
  formNote: '형태예요.',
  wordId: '',
}
const turn = { ...figure, sentence: 2, text: 'turn out', parts: ['turned out'], forms: ['turned out'], meaning: '알고 보니' }
const parse = (expressions: unknown[], known: VocabWord[] = [], from = sentences) =>
  parseExtraction(JSON.stringify({ translations, expressions }), { sentences: from, known }).expressions
const KNOWN: VocabWord = { ...VOCAB_WORD, status: 'known' }

describe('parseExtraction', () => {
  it('이야기 순서로 놓고, 활용형에 기본형을 넣는다', () => {
    const result = parse([turn, figure])
    expect(result.map(({ text }) => text)).toEqual(['figure out', 'turn out'])
    expect(result[0]).toMatchObject({ parts: ['figure', 'out'], forms: ['figure out', 'figured out'] })
    expect(result[0]).not.toHaveProperty('wordId')
  })

  it('해석에 정말 있는 부분만 색칠할 곳으로 둔다 (D39)', () => {
    expect(parse([{ ...figure, koParts: ['해석'] }])[0].koParts).toEqual(['해석'])
    // 다른 문장의 해석이거나, 없는 말이거나, 비었으면 뺀다. 표현은 그대로 쓴다.
    for (const koParts of [['해석 2'], ['찾아내다'], [], undefined]) {
      expect(parse([{ ...figure, koParts }])[0]).not.toHaveProperty('koParts')
    }
  })

  it('원문에 없는 표현, 없는 문장, 빠진 항목은 버린다', () => {
    const fakes = [
      { ...figure, text: 'run into', parts: ['run into'], forms: [] },
      { ...figure, sentence: 99 },
      { ...figure, reason: '' },
      { ...figure, kind: 'slang' },
      { ...turn, sentence: 3 },
    ]
    expect(parse([...fakes, turn])).toHaveLength(1)
  })

  it('표시된 문장에서는 뽑지 않는다', () => {
    expect(parse([figure, turn], [], [{ ...sentences[0], clear: false }, ...sentences.slice(1)])).toHaveLength(1)
  })

  it('같은 뜻을 되풀이하거나 겹치는 표현은 하나만 둔다', () => {
    const overlap = { ...figure, text: 'figure', kind: 'word', parts: ['figure'], forms: ['figure'], meaning: '생각하다' }
    expect(parse([figure, figure, overlap])).toHaveLength(1)
  })

  it('배우는 중인 뜻은 번호를 잇고, 이미 아는 뜻은 버린다', () => {
    const same = { ...figure, wordId: 'figure-out-1' }
    expect(parse([same], [VOCAB_WORD])[0].wordId).toBe('figure-out-1')
    expect(parse([same], [KNOWN])).toEqual([])
    expect(parse([figure], [KNOWN])).toHaveLength(1)
  })

  it('없는 번호나 다른 표현의 번호는 믿지 않는다', () => {
    expect(parse([{ ...figure, wordId: 'figure-out-7' }], [VOCAB_WORD])[0]).not.toHaveProperty('wordId')
    expect(parse([{ ...turn, wordId: 'figure-out-1' }], [VOCAB_WORD])[0]).not.toHaveProperty('wordId')
  })

  it('30개까지만 둔다', () => {
    const many = Array.from({ length: 40 }, (_, i) => ({ id: i + 1, text: `Word${i} here.`, clear: true }))
    const json = JSON.stringify({
      translations: many.map(({ id }) => ({ id, ko: '해석' })),
      expressions: many.map(({ id }, i) => ({ ...figure, sentence: id, text: `word${i}`, kind: 'word', parts: [`Word${i}`] })),
    })
    expect(parseExtraction(json, { sentences: many, known: [] }).expressions).toHaveLength(30)
  })

  it.each([
    ['JSON이 아님', '{"translations": ['],
    ['null', 'null'],
    ['목록이 없음', '{"translations": []}'],
    ['해석이 빠짐', JSON.stringify({ translations: translations.slice(1), expressions: [figure] })],
    ['빈 해석', JSON.stringify({ translations: [{ id: 1, ko: ' ' }, ...translations.slice(1)], expressions: [] })],
  ])('%s이면 쓰지 않는다', (_, json) => {
    expect(() => parseExtraction(json, { sentences, known: [] })).toThrowError(
      expect.objectContaining({ name: 'AiError', kind: 'format' }),
    )
  })
})

it('단어장의 번호와 뜻만 보내고, 글은 지시문과 나눠 보낸다', () => {
  const { input } = extractRequest({ model: 'm', level: 'B1', sentences, known: [VOCAB_WORD] })
  expect(input[0].text).not.toContain('turned out fine')
  expect(JSON.parse(input[1].text).notebook).toEqual([
    { id: 'figure-out-1', text: 'figure out', meaning: '방법을 찾아내다', status: 'learning' },
  ])
})

describe('화자 (D32)', () => {
  const input = { model: 'm', level: 'B1' as const, sentences, known: [] }

  it('붙여 넣은 글에서만 화자를 묻는다', () => {
    expect(JSON.stringify(extractRequest({ ...input, askSpeakers: true }))).toContain('speaker')
    expect(JSON.stringify(extractRequest(input))).not.toContain('speaker')
  })

  it('답한 화자를 글 자료의 문장에 넣고, 지문은 비워 둔다', () => {
    const rows = translations.map((row, index) => ({ ...row, speaker: ['Ben', '', 'woman'][index] }))
    const extraction = parseExtraction(JSON.stringify({ translations: rows, expressions: [figure] }), { sentences, known: [] })
    const text = textMaterial("We'll figure something out. It turned out fine. We gave up.", 't', '2026-12-29')
    expect(addExtraction(text, '1', extraction).sentences.map(({ speaker }) => speaker)).toEqual(['Ben', undefined, 'A'])
    // 영상은 받아쓸 때 들은 화자를 지킨다.
    const video = { ...text, source: { ...text.source, kind: 'video' as const } }
    expect(addExtraction(video, '1', extraction).sentences.some(({ speaker }) => speaker)).toBe(false)
  })
})
