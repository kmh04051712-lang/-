import { cn } from '@/lib/utils'

interface TimeLinkProps {
  time: string
  className?: string
}

export function TimeLink({ time, className }: TimeLinkProps) {
  return (
    <button
      type="button"
      className={cn('text-base text-primary underline underline-offset-4 hover:no-underline', className)}
    >
      {time}
    </button>
  )
}
