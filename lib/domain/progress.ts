import { defaultPart } from '@/lib/domain/parts'
import { currentBatch } from '@/lib/domain/picking'
import { batchPhase, storiesOf } from '@/lib/domain/story'
import type { MaterialFile } from '@/lib/domain/types'

export interface Progress {
  label: string
  done: number
  total: number
  finished: boolean
}

/** 자료 목록에 보여줄 진행. 멈춘 곳이 있으면 그곳을, 없으면 끝난 부분의 수를 알린다. */
export function materialProgress(material: MaterialFile): Progress {
  const { parts, batches } = material
  const solving = batches.find((item) => batchPhase(material, item) === 'story')
  if (solving) {
    const stories = storiesOf(material, solving)
    const total = stories.reduce((sum, { blanks }) => sum + blanks.length, 0)
    const done = stories.reduce((sum, { answers }) => sum + Object.keys(answers).length, 0)
    return { label: `빈칸 ${done}/${total}`, done, total, finished: false }
  }
  const batch = batches.find(({ items, choices }) => items.some((id) => !(id in choices)))
  if (batch) {
    const done = batch.items.filter((id) => id in batch.choices).length
    return { label: `${done}/${batch.items.length} 고름`, done, total: batch.items.length, finished: false }
  }
  if (batches.some((item) => batchPhase(material, item) === 'ready')) {
    return { label: '이야기 풀기 전', done: 0, total: 0, finished: false }
  }

  const total = parts.length
  const done = parts.filter(({ no, status }) => status === 'done' && batches.some(({ part }) => part === no)).length
  if (total > 0 && done === total) return { label: '끝', done, total, finished: true }
  if (done > 0) return { label: `부분 ${done}/${total} 끝`, done, total, finished: true }

  const has = (status: string) => parts.some((part) => part.status === status)
  const label = has('done')
    ? '표현 고르기 전'
    : has('transcribed')
      ? '표현 뽑기 전'
      : has('failed')
        ? '받아쓰기 실패'
        : '받아쓰기 전'
  return { label, done: 0, total, finished: false }
}

/** 멈춘 곳. pick: 고르는 중(next는 아직 고르지 않은 첫 표현의 순서), ready: 다 골라 이야기를 풀 차례, story: 이야기의 몇 번째 대목 (W10) */
export type StopPoint = { kind: 'pick'; done: number; next: number } | { kind: 'ready' } | { kind: 'story'; at: number }

/** 이 자료를 열면 이어질 곳. 아직 시작하지 않았거나 다 끝났으면 null */
export function stopPoint(material: MaterialFile): StopPoint | null {
  const batch = currentBatch(material, defaultPart(material)?.no)
  if (!batch) return null
  const phase = batchPhase(material, batch)
  if (phase === 'story') return { kind: 'story', at: storiesOf(material, batch).findIndex(({ done }) => !done) + 1 }
  if (phase === 'ready' && batch.items.length > 0) return { kind: 'ready' }
  const done = Object.keys(batch.choices).length
  return phase === 'pick' && done > 0 ? { kind: 'pick', done, next: batch.items.findIndex((id) => !(id in batch.choices)) + 1 } : null
}
