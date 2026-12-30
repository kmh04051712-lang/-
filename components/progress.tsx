import { cn } from '@/lib/utils'

/** 이보다 많으면 칸이 너무 가늘어져 한 줄로 채운다. */
const MAX_PIECES = 12

/** 진행 막대. 숫자는 늘 옆에 글자로 함께 적는다. */
export function Progress({ done, total, className }: { done: number; total: number; className?: string }) {
  const split = total > 0 && total <= MAX_PIECES
  return (
    <span
      aria-hidden="true"
      className={cn('flex h-2 w-32 shrink-0 gap-1 overflow-hidden rounded-full', !split && 'bg-secondary-hover', className)}
    >
      {split ? (
        Array.from({ length: total }, (_, index) => (
          <span
            key={index}
            className={cn('h-full flex-1 rounded-full transition-colors duration-300', index < done ? 'bg-primary' : 'bg-secondary-hover')}
          />
        ))
      ) : (
        <span
          className="h-full rounded-full bg-primary transition-[width] duration-300"
          style={{ width: `${total ? (done / total) * 100 : 0}%` }}
        />
      )}
    </span>
  )
}
