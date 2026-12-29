import { describe, expect, it } from 'vitest'
import { countMarks, readTrial, type Trial } from '@/lib/domain/trial'

const trial: Trial = {
  version: 1,
  model: 'gemini-3.5-flash-lite',
  videoId: '9hE5-98ZeCg',
  range: { from: 180, to: 780 },
  requestedAt: '2026-12-29T08:00:00.000Z',
  elapsedMs: 41_000,
  usage: {},
  text: '{"dialogues":[{"topic":"막차","sentences":[{"time":"03:01","text":"Hi.","clear":true}]}]}',
  marks: { 1: { text: true } },
  badSplits: [],
}

describe('readTrial', () => {
  it('저장한 그대로 다시 읽는다', () => {
    expect(readTrial(JSON.stringify(trial))).toEqual({ ok: true, trial })
  })
  it.each(['', 'null', '{}', JSON.stringify({ ...trial, text: '{' }), JSON.stringify({ ...trial, videoId: 'x"' })])(
    '다른 파일은 받지 않는다: %s',
    (json) => expect(readTrial(json).ok).toBe(false),
  )
})

it('고른 문장 중 맞은 수와 확인한 수를 센다', () => {
  const marks = { 1: { text: true }, 2: { text: false }, 3: { time: true }, 9: { text: true } }
  expect(countMarks(marks, [1, 2, 3], 'text')).toEqual({ good: 1, checked: 2 })
})
