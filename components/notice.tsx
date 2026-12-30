import type { ReactNode } from 'react'
import { cn } from '@/lib/utils'

export type NoticeTone = 'default' | 'correct' | 'form' | 'diff'

const TONE_CLASS: Record<NoticeTone, string> = {
  default: 'border bg-card',
  correct: 'bg-state-correct',
  form: 'bg-state-form',
  diff: 'bg-state-diff',
}

interface NoticeProps {
  icon: ReactNode
  title?: string | null
  children?: ReactNode
  actions?: ReactNode
  tone?: NoticeTone
  className?: string
}

export function Notice({ icon, title, children, actions, tone = 'default', className }: NoticeProps) {
  return (
    <div
      className={cn(
        'flex items-start gap-6 rounded-xl p-6',
        TONE_CLASS[tone],
        className,
      )}
    >
      <div className="flex w-28 shrink-0 justify-center [&>svg]:h-auto [&>svg]:w-full">{icon}</div>
      <div className="flex min-w-0 flex-1 flex-col gap-2">
        {title ? <p className="text-xl font-bold text-balance">{title}</p> : null}
        {children ? <div className="text-base text-pretty">{children}</div> : null}
        {actions ? <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-3">{actions}</div> : null}
      </div>
    </div>
  )
}

export function ActionNote({ children }: { children: ReactNode }) {
  return <span className="text-base text-muted-foreground">{children}</span>
}
