import type { MaterialFile } from '@/lib/domain/types'

export interface Progress {
  label: string
  done: number
  total: number
  finished: boolean
}

/** 자료 목록에 보여줄 진행. 멈춘 곳이 있으면 그곳을, 없으면 끝난 부분의 수를 알린다. */
export function materialProgress({ parts, batches, stories }: MaterialFile): Progress {
  const batch = batches.find(({ items, choices }) => items.some((id) => !(id in choices)))
  if (batch) {
    const done = batch.items.filter((id) => id in batch.choices).length
    return { label: `${done}/${batch.items.length} 고름`, done, total: batch.items.length, finished: false }
  }
  const story = stories.find((item) => !item.done)
  if (story) {
    const done = story.blanks.filter((id) => id in story.answers).length
    return { label: `빈칸 ${done}/${story.blanks.length}`, done, total: story.blanks.length, finished: false }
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
