import type { ReactNode } from 'react'
import { Fish, staticFish } from '@/mockup/components/fish'
import type { PartCardData } from '@/mockup/lib/mock-data'

interface PartCardProps {
  part: PartCardData
  action?: ReactNode
}

export function PartCard({ part, action }: PartCardProps) {
  if (part.waiting) {
    return (
      <article className="flex flex-col gap-1 rounded-xl border bg-card p-6">
        <h2 className="text-xl font-bold">{part.title}</h2>
        <p className="text-base text-muted-foreground">기다리는 중</p>
      </article>
    )
  }

  return (
    <article className="flex flex-col gap-2 rounded-xl border bg-card p-6">
      <div className="flex flex-wrap items-baseline gap-x-3">
        <h2 className="text-xl font-bold">{part.title}</h2>
        <span className="text-base text-muted-foreground">{part.range}</span>
      </div>
      <p className="text-base font-medium">{part.topic}</p>
      <p className="flex items-center gap-2 text-base">
        {part.statusFish === 'done' ? <Fish text={staticFish('^')} /> : null}
        <span>{part.statusText}</span>
      </p>
      <p className="text-base text-muted-foreground">{part.counts}</p>
      {part.saved ? <p className="text-base text-muted-foreground">{part.saved}</p> : null}
      {action ? <div className="mt-2">{action}</div> : null}
    </article>
  )
}
