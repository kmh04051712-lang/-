import { expect, it } from 'vitest'
import { materialProgress } from '@/lib/domain/progress'
import type { MaterialExpression, MaterialFile, PartStatus } from '@/lib/domain/types'

const make = (statuses: PartStatus[], over: Partial<MaterialFile> = {}): MaterialFile => ({
  version: 1,
  source: { kind: 'text', title: 't', addedAt: '2026-12-29' },
  parts: statuses.map((status, index) => ({ no: String(index + 1), status })),
  sentences: [],
  expressions: [],
  batches: [],
  stories: [],
  ...over,
})
const EXPRESSION: MaterialExpression = {
  id: 'x1', part: '1', wordId: 'a-1', text: 'give up', kind: 'phrasal', meaning: '포기하다', sentence: 1,
  parts: ['gave up'], forms: [], formNote: '', reason: '',
}
const picked = { part: '1', items: ['x1'], choices: { x1: 'learn' as const } }

it.each<[string, MaterialFile]>([
  ['받아쓰기 전', make(['waiting'])],
  ['받아쓰기 실패', make(['failed'])],
  ['표현 뽑기 전', make(['transcribed'])],
  ['표현 고르기 전', make(['done'])],
  ['1/2 고름', make(['done'], { batches: [{ part: '1', items: ['x1', 'x2'], choices: { x2: 'known' } }] })],
  [
    '빈칸 1/2',
    make(['done'], {
      batches: [picked],
      expressions: ['a-1', 'b-1'].map((wordId) => ({ ...EXPRESSION, wordId })),
      stories: [{ sentences: [1], blanks: ['a-1', 'b-1'], answers: { 'a-1': { input: 'a', result: 'correct' } }, done: false }],
    }),
  ],
  // 다른 부분에 고를 것이 있어도, 열리는 곳인 풀던 이야기를 알린다.
  [
    '빈칸 0/1',
    make(['done', 'done'], {
      batches: [picked, { part: '2', items: ['x2'], choices: {} }],
      expressions: [EXPRESSION],
      stories: [{ sentences: [1], blanks: ['a-1'], items: ['x1'], answers: {}, done: false }],
    }),
  ],
  [
    '이야기 풀기 전',
    make(['done'], {
      batches: [picked],
      expressions: [EXPRESSION],
      sentences: [{ id: 1, text: 'We gave up.', clear: true }],
    }),
  ],
  ['부분 1/3 끝', make(['done', 'done', 'waiting'], { batches: [picked] })],
  ['끝', make(['done'], { batches: [picked] })],
])('%s', (label, material) => expect(materialProgress(material).label).toBe(label))
