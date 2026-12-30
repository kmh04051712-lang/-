import { cn } from '@/lib/utils'

const SOLID = { fill: 'none', stroke: 'currentColor', strokeWidth: 3, strokeLinecap: 'round', strokeLinejoin: 'round' } as const
const DASHED = { ...SOLID, strokeDasharray: '1 6', opacity: 0.65 }

/** 끊긴 대화. 점선인 쪽이 잘린 쪽이고, 남은 내용이 없으면 모두 점선이다. */
export function CutBubble({ side, className }: { side: 'start' | 'end' | 'none'; className?: string }) {
  const none = side === 'none'
  return (
    <svg aria-hidden="true" viewBox="0 0 60 44" className={cn('h-6 w-auto shrink-0 text-primary', className)}>
      <g transform={side === 'start' ? 'matrix(-1 0 0 1 60 0)' : undefined}>
        <path d="M32 4H12a8 8 0 0 0-8 8v14a8 8 0 0 0 8 8h2v7l8-7h10" {...(none ? DASHED : SOLID)} />
        <path d="M32 4h16a8 8 0 0 1 8 8v14a8 8 0 0 1-8 8H32" {...DASHED} />
        {none ? null : <path d="M14 15h18M14 24h11" {...SOLID} />}
      </g>
    </svg>
  )
}
