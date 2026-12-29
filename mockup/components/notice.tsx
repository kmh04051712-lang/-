import type { ReactNode } from 'react'
import { cn } from '@/lib/utils'

export type NoticeTone = 'default' | 'correct' | 'form' | 'diff'

const TONE_CLASS: Record<NoticeTone, string> = {
  default: 'bg-card',
  correct: 'bg-state-correct',
  form: 'bg-state-form',
  diff: 'bg-state-diff',
}

interface NoticeProps {
  fish: ReactNode
  meme?: string | null
  children?: ReactNode
  actions?: ReactNode
  tone?: NoticeTone
  className?: string
}

export function Notice({ fish, meme, children, actions, tone = 'default', className }: NoticeProps) {
  return (
    <div
      className={cn(
        'flex items-start gap-6 rounded-xl border p-6',
        TONE_CLASS[tone],
        className,
      )}
    >
      <div className="w-40 shrink-0 pt-0.5">{fish}</div>
      <div className="flex min-w-0 flex-1 flex-col gap-2">
        {meme ? <p className="text-xl font-semibold text-balance">{meme}</p> : null}
        {children ? <div className="text-base text-pretty">{children}</div> : null}
        {actions ? <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-3">{actions}</div> : null}
      </div>
    </div>
  )
}

export function ActionNote({ children }: { children: ReactNode }) {
  return <span className="text-base text-muted-foreground">{children}</span>
}
