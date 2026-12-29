'use client'

import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from 'react'
import { EMPTY_DRAFT, type StoryDraft } from '@/components/story-views'
import type { AnswerResult } from '@/lib/domain/types'
import { REVIEW_BATCH_SIZE, REVIEW_DUE_TOTAL } from '@/lib/mock-data'

export type ReviewSummary = Record<AnswerResult, number>

interface ReviewContextValue {
  due: number
  batch: number
  draft: StoryDraft
  setDraft: (change: (now: StoryDraft) => StoryDraft) => void
  summary: ReviewSummary | null
  finishBatch: (results: AnswerResult[]) => void
}

const ReviewContext = createContext<ReviewContextValue | null>(null)

export function ReviewProvider({ children }: { children: ReactNode }) {
  const [due, setDue] = useState(REVIEW_DUE_TOTAL)
  const [draft, setDraft] = useState(EMPTY_DRAFT)
  const [summary, setSummary] = useState<ReviewSummary | null>(null)
  const batch = Math.min(due, REVIEW_BATCH_SIZE)

  const finishBatch = useCallback(
    (results: AnswerResult[]) => {
      const count = (wanted: AnswerResult) => results.filter((result) => result === wanted).length
      // 시안에는 대목이 하나뿐이라 나머지 표현은 맞은 것으로 센다.
      const rest = Math.max(0, batch - results.length)
      setSummary({ correct: count('correct') + rest, form: count('form'), different: count('different') })
      setDue((current) => current - Math.min(current, REVIEW_BATCH_SIZE))
      setDraft(EMPTY_DRAFT)
    },
    [batch],
  )

  const value = useMemo<ReviewContextValue>(
    () => ({ due, batch, draft, setDraft, summary, finishBatch }),
    [due, batch, draft, summary, finishBatch],
  )

  return <ReviewContext.Provider value={value}>{children}</ReviewContext.Provider>
}

export function useReview(): ReviewContextValue {
  const value = useContext(ReviewContext)
  if (!value) throw new Error('useReview must be used inside ReviewProvider')
  return value
}
