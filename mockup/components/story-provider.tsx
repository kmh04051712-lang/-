'use client'

import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from 'react'
import { INITIAL_PICKS, type PickChoice } from '@/mockup/lib/mock-data'
import type { Picks } from '@/mockup/lib/screens'

interface StoryContextValue {
  picks: Picks
  setPick: (id: number, choice: PickChoice) => void
  resetPicks: (next: Picks) => void
  answers: string[]
  setAnswer: (index: number, value: string) => void
  hasTyped: boolean
}

const StoryContext = createContext<StoryContextValue | null>(null)

export function StoryProvider({ children }: { children: ReactNode }) {
  const [picks, setPicks] = useState<Picks>(INITIAL_PICKS)
  const [answers, setAnswers] = useState<string[]>(['', '', '', ''])

  const setPick = useCallback((id: number, choice: PickChoice) => {
    setPicks((current) => ({ ...current, [id]: choice }))
  }, [])

  const setAnswer = useCallback((index: number, value: string) => {
    setAnswers((current) => current.map((item, i) => (i === index ? value : item)))
  }, [])

  const value = useMemo<StoryContextValue>(
    () => ({
      picks,
      setPick,
      resetPicks: setPicks,
      answers,
      setAnswer,
      hasTyped: answers.some((answer) => answer.trim().length > 0),
    }),
    [picks, setPick, answers, setAnswer],
  )

  return <StoryContext.Provider value={value}>{children}</StoryContext.Provider>
}

export function useStory(): StoryContextValue {
  const value = useContext(StoryContext)
  if (!value) throw new Error('useStory must be used inside StoryProvider')
  return value
}
