import type { ReactNode } from 'react'
import type { MaterialSentence } from '@/lib/domain/types'

/** 문장 96개, 잘 안 들리거나 끊긴 문장 4개 (I5) */
export function sentenceCounts(sentences: MaterialSentence[]): string {
  const used = sentences.filter(({ skip }) => !skip)
  const unclear = used.filter(({ clear }) => !clear).length
  return `문장 ${used.length}개, 잘 안 들리거나 끊긴 문장 ${unclear}개`
}

interface PartCardProps {
  title: string
  /** 아직 읽지 않은 부분은 어디까지인지 모른다. */
  range?: string
  /** 받아쓰기 전에는 모른다. */
  topic?: string
  status: ReactNode
  counts?: string
  action?: ReactNode
}

/** 부분 하나의 처리 상태. 가짜 퍼센트는 쓰지 않는다 (I5). */
export function PartCard({ title, range, topic, status, counts, action }: PartCardProps) {
  return (
    <article className="flex flex-col gap-2 rounded-xl border bg-card p-6">
      <div className="flex flex-wrap items-baseline gap-x-3">
        <h2 className="text-xl font-bold">{title}</h2>
        {range ? <span className="text-base text-muted-foreground">{range}</span> : null}
      </div>
      {topic ? <p className="text-base font-medium">{topic}</p> : null}
      <p className="text-base">{status}</p>
      {counts ? <p className="text-base text-muted-foreground tabular-nums">{counts}</p> : null}
      {action ? <div className="mt-1">{action}</div> : null}
    </article>
  )
}
