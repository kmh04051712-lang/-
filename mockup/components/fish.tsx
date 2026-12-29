'use client'

import { useEffect, useRef } from 'react'
import { cn } from '@/lib/utils'

export type FishEye = 'o' | '^' | '~' | '?' | 'O' | '-' | 'x'

export function progressFish(done: number, total: number, eye: FishEye = 'o'): string {
  return `><${'('.repeat(done)}${':'.repeat(Math.max(0, total - done))}${eye}>`
}

export function staticFish(eye: FishEye = 'o'): string {
  return `><(((${eye}>`
}

export const CUT_START_FISH = '// (((o>'
export const CUT_END_FISH = '><(((  //'
export const CUT_LONG_FISH = '><((((((  //'
export const CUT_NONE_FISH = '//'

interface FishProps {
  text: string
  className?: string
}

export function Fish({ text, className }: FishProps) {
  const filled = (text.match(/\(/g) ?? []).length
  const previous = useRef<number | null>(null)
  if (previous.current === null) previous.current = filled
  const from = previous.current

  useEffect(() => {
    previous.current = filled
  })

  let seen = 0
  const chars = Array.from(text).map((char, index) => {
    if (char === '(') {
      seen += 1
      if (seen > from) {
        return (
          <span key={index} className="fish-scale-new">
            {char}
          </span>
        )
      }
    }
    return char
  })

  return (
    <span aria-hidden="true" className={cn('fish text-base', className)}>
      {chars}
    </span>
  )
}

interface FishBubblesProps {
  text: string
  bubbles: string[]
  className?: string
}

export function FishBubbles({ text, bubbles, className }: FishBubblesProps) {
  return (
    <span aria-hidden="true" className={cn('fish text-base', className)}>
      {text}
      {bubbles.map((bubble, index) => (
        <span
          key={index}
          className="fish-bubble"
          style={{ animationDelay: `${index * 0.5}s` }}
        >
          {` ${bubble}`}
        </span>
      ))}
    </span>
  )
}
