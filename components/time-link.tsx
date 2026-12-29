import { cn } from '@/lib/utils'

interface TimeLinkProps {
  time: string
  /** 유튜브의 그 장면. 주소를 모르면 시간만 보인다. */
  href?: string | null
  className?: string
}

export function TimeLink({ time, href, className }: TimeLinkProps) {
  if (!href) return <span className={cn('text-base text-muted-foreground', className)}>{time}</span>
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      aria-label={`${time} 장면을 유튜브에서 열기 (새 탭)`}
      className={cn('text-base text-primary underline underline-offset-4 hover:no-underline', className)}
    >
      {time}
    </a>
  )
}
