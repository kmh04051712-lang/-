import { describe, expect, it } from 'vitest'
import {
  allSentences,
  countOddTimes,
  detectTimeBase,
  parseSpokenTime,
  parseTranscript,
  pickEvenly,
  toVideoTime,
} from '@/lib/domain/transcript'

const sentence = (over: object = {}) => ({ time: '04:05', text: "We'll figure something out.", clear: true, ...over })
const answer = (sentences: unknown = [sentence()], topic: unknown = '막차') =>
  JSON.stringify({ dialogues: [{ topic, sentences }] })

describe('parseSpokenTime', () => {
  it.each([
    ['04:05', 245],
    ['4:05', 245],
    ['04:05.5', 245.5],
    ['75:00', 4500],
    ['1:02:03', 3723],
  ])('%s → %s초', (text, seconds) => expect(parseSpokenTime(text)).toBe(seconds))

  it.each(['', '245', '4:60', '1:75:00', '4분 5초'])('"%s"는 시간이 아니다', (text) => {
    expect(parseSpokenTime(text)).toBeNull()
  })
})

describe('parseTranscript', () => {
  it('문장에 차례대로 번호를 붙인다', () => {
    const text = JSON.stringify({
      dialogues: [
        { topic: '막차', sentences: [sentence(), sentence({ time: '04:09', clear: false })] },
        { topic: '새 직장', sentences: [sentence({ time: '05:00' })] },
      ],
    })
    const parsed = parseTranscript(text)
    if (!parsed.ok) throw new Error(parsed.reason)
    expect(allSentences(parsed.transcript).map(({ id, time, clear }) => [id, time, clear])).toEqual([
      [1, 245, true],
      [2, 249, false],
      [3, 300, true],
    ])
  })

  it.each([
    ['중간에 잘린 답', answer().slice(0, -5)],
    ['목록이 없음', '{}'],
    ['대화가 없음', '{"dialogues":[]}'],
    ['문장이 없음', answer([])],
    ['주제가 없음', answer([sentence()], ' ')],
    ['내용이 빔', answer([sentence({ text: '' })])],
    ['시간이 숫자', answer([sentence({ time: 245 })])],
    ['표시가 글자', answer([sentence({ clear: 'true' })])],
    ['문장 하나만 틀림', answer([sentence(), null])],
  ])('%s이면 받지 않는다', (_, text) => expect(parseTranscript(text).ok).toBe(false))
})

describe('시간 기준', () => {
  const range = { from: 180, to: 780 }

  it('원본 기준을 알아본다', () => {
    expect(detectTimeBase([182, 400, 779], range)).toBe('original')
  })
  it('잘라 낸 구간 기준을 알아보고 원본으로 맞춘다', () => {
    expect(detectTimeBase([2, 220, 599], range)).toBe('clip')
    expect(toVideoTime(2, 'clip', range)).toBe(182)
    expect(toVideoTime(182, 'original', range)).toBe(182)
  })
  it('0:00에서 시작하면 둘이 같다', () => {
    expect(detectTimeBase([0, 599], { from: 0, to: 600 })).toBe('original')
  })
  it('두 기준에 모두 맞으면 모른다고 한다', () => {
    expect(detectTimeBase([200, 400], range)).toBeNull()
  })
  it('구간 밖이거나 거꾸로 간 시간을 센다', () => {
    expect(countOddTimes([100, 182, 400, 390, 900], range)).toEqual({ outside: 2, backward: 1 })
  })
})

describe('pickEvenly', () => {
  it('겹치지 않게 고르게 고른다', () => {
    const picked = pickEvenly(Array.from({ length: 101 }, (_, i) => i), 20)
    expect(new Set(picked).size).toBe(20)
    expect(picked[0]).toBeLessThan(5)
    expect(picked[19]).toBeGreaterThan(95)
  })
  it('모자라면 모두 고른다', () => expect(pickEvenly([1, 2], 20)).toEqual([1, 2]))
})

describe('opens로 대화 나누기', () => {
  const topics = (...sentences: object[]) => {
    const parsed = parseTranscript(answer(sentences))
    return parsed.ok ? parsed.transcript.dialogues.map(({ topic, sentences }) => [topic, sentences.map(({ id }) => id)]) : parsed
  }
  it('새 이야기가 시작되는 문장에서 나누고 번호는 이어 간다', () => {
    expect(topics(sentence({ opens: '첫 질문' }), sentence({ opens: '' }), sentence({ opens: '다음 질문' }))).toEqual([
      ['첫 질문', [1, 2]],
      ['다음 질문', [3]],
    ])
  })
  it('문장이 끝나지 않은 곳에서는 나누지 않는다', () => {
    expect(topics(sentence({ text: 'We ended up' }), sentence({ opens: '웃음' }))).toHaveLength(1)
  })
})
