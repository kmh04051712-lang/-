'use client'

import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from 'react'
import type { GradeResult } from '@/mockup/lib/grade'
import { REVIEW_BATCH_SIZE, REVIEW_DUE_TOTAL, type GradeStatus } from '@/mockup/lib/mock-data'

const EMPTY_ANSWERS = ['', '', '', '']

export type ReviewSummary = Record<GradeStatus, number>

interface ReviewContextValue {
  due: number
  batch: number
  answers: string[]
  setAnswer: (index: number, value: string) => void
  summary: ReviewSummary | null
  finishBatch: (results: GradeResult[]) => void
}

const ReviewContext = createContext<ReviewContextValue | null>(null)

export function ReviewProvider({ children }: { children: ReactNode }) {
  const [due, setDue] = useState(REVIEW_DUE_TOTAL)
  const [answers, setAnswers] = useState<string[]>(EMPTY_ANSWERS)
  const [summary, setSummary] = useState<ReviewSummary | null>(null)
  const batch = Math.min(due, REVIEW_BATCH_SIZE)

  const setAnswer = useCallback((index: number, value: string) => {
    setAnswers((current) => current.map((item, i) => (i === index ? value : item)))
  }, [])

  const finishBatch = useCallback(
    (results: GradeResult[]) => {
      const count = (status: GradeStatus) => results.filter((result) => result.status === status).length
      // 시안에는 대목이 하나뿐이라 나머지 표현은 맞은 것으로 센다.
      const rest = Math.max(0, batch - results.length)
      setSummary({ correct: count('correct') + rest, form: count('form'), differs: count('differs') })
      setDue((current) => current - Math.min(current, REVIEW_BATCH_SIZE))
      setAnswers(EMPTY_ANSWERS)
    },
    [batch],
  )

  const value = useMemo<ReviewContextValue>(
    () => ({ due, batch, answers, setAnswer, summary, finishBatch }),
    [due, batch, answers, setAnswer, summary, finishBatch],
  )

  return <ReviewContext.Provider value={value}>{children}</ReviewContext.Provider>
}

export function useReview(): ReviewContextValue {
  const value = useContext(ReviewContext)
  if (!value) throw new Error('useReview must be used inside ReviewProvider')
  return value
}
