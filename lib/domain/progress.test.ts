import { expect, it } from 'vitest'
import { materialProgress } from '@/lib/domain/progress'
import type { MaterialFile, PartStatus } from '@/lib/domain/types'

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
      stories: [{ sentences: [1], blanks: ['a-1', 'b-1'], answers: { 'a-1': { input: 'a', result: 'correct' } }, done: false }],
    }),
  ],
  ['부분 1/3 끝', make(['done', 'done', 'waiting'], { batches: [picked] })],
  ['끝', make(['done'], { batches: [picked] })],
])('%s', (label, material) => expect(materialProgress(material).label).toBe(label))
