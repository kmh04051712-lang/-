import type { ReactNode } from 'react'
import { cn } from '@/lib/utils'

interface ScreenFrameProps {
  srTitle: string
  children: ReactNode
  narrow?: boolean
  className?: string
}

export function ScreenFrame({ srTitle, children, narrow, className }: ScreenFrameProps) {
  return (
    <main
      className={cn(
        'mx-auto flex w-full flex-col gap-4 px-6 pt-8 pb-36 has-[[data-heading]]:pt-24',
        narrow ? 'max-w-[640px]' : 'max-w-[880px]',
        className,
      )}
    >
      <h1 className="sr-only">{srTitle}</h1>
      {children}
    </main>
  )
}
