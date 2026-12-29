'use client'

import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'

interface SegmentedProps<T extends string> {
  label: string
  /** 아직 고르지 않았으면 null */
  value: T | null
  options: { value: T; label: string }[]
  onChange: (value: T) => void
  size?: 'default' | 'sm'
  className?: string
}

export function Segmented<T extends string>({
  label,
  value,
  options,
  onChange,
  size = 'default',
  className,
}: SegmentedProps<T>) {
  return (
    <div role="group" aria-label={label} className={cn('inline-flex gap-2', className)}>
      {options.map((option) => {
        const selected = option.value === value
        return (
          <Button
            key={option.value}
            type="button"
            variant="outline"
            size={size}
            aria-pressed={selected}
            onClick={() => onChange(option.value)}
            className={cn(
              'border-2',
              selected && 'border-primary bg-accent text-foreground hover:bg-accent',
            )}
          >
            {option.label}
          </Button>
        )
      })}
    </div>
  )
}
