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
    <div role="group" aria-label={label} className={cn('inline-flex w-fit gap-1 rounded-lg bg-secondary p-1', className)}>
      {options.map((option) => {
        const selected = option.value === value
        return (
          <Button
            key={option.value}
            type="button"
            variant="ghost"
            size="sm"
            aria-pressed={selected}
            onClick={() => onChange(option.value)}
            className={cn(
              'rounded-md text-foreground',
              size === 'default' && 'px-4 text-base',
              selected && 'border-primary bg-card text-primary hover:bg-card hover:text-primary',
            )}
          >
            {option.label}
          </Button>
        )
      })}
    </div>
  )
}
