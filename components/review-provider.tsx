'use client'

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { storageErrorText, useNotebook } from '@/components/notebook-provider'
import { useStory, type AskRequest } from '@/components/story-provider'
import { draftInputs, EMPTY_DRAFT, type StoryDraft } from '@/lib/domain/blanks'
import { today } from '@/lib/domain/dates'
import type { MaterialExpression } from '@/lib/domain/types'
import { explainReview, saveReviewAccepted, saveReviewAnswers, saveReviewStart } from '@/lib/files/intake'

/**
 * idle: 시작 화면, playing: 빈칸을 푸는 중, ended: 묶음을 마침.
 * 다른 화면에 다녀와도 그대로다. 앱을 새로 열면 idle이라 이어 할지 묻는다 (R7).
 */
type ReviewStep = 'idle' | 'playing' | 'ended'

interface ReviewContextValue {
  step: ReviewStep
  /** 방금 채점해 결과를 보여주는 표현 번호들 */
  graded: string[] | null
  draft: StoryDraft
  setDraft: (change: (now: StoryDraft) => StoryDraft) => void
  begin: () => Promise<void>
  check: (items: MaterialExpression[]) => Promise<void>
  /** 채점 결과를 닫는다. */
  next: () => void
  accept: (wordId: string, on: boolean) => void
  diffOf: (wordId: string) => AskRequest | undefined
  explain: (wordId: string) => Promise<void>
  saving: boolean
  error: string | null
}

const ReviewContext = createContext<ReviewContextValue | null>(null)

export function ReviewProvider({ children }: { children: ReactNode }) {
  const { store } = useNotebook()
  const { ask, requestOf } = useStory()
  const [step, setStep] = useState<ReviewStep>('idle')
  const [graded, setGraded] = useState<string[] | null>(null)
  const [draft, setDraft] = useState(EMPTY_DRAFT)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const busy = useRef(false)

  // 다른 기록을 열면 처음부터 다시 본다.
  useEffect(
    () => () => {
      setStep('idle')
      setGraded(null)
      setDraft(EMPTY_DRAFT)
      setError(null)
    },
    [store],
  )

  const save = useCallback(async (work: () => Promise<void>, done?: () => void) => {
    if (busy.current) return
    busy.current = true
    setSaving(true)
    setError(null)
    try {
      await work()
      done?.()
    } catch (reason) {
      setError(storageErrorText(reason))
    } finally {
      busy.current = false
      setSaving(false)
    }
  }, [])

  const begin = useCallback(async () => {
    if (!store) return
    await save(
      () => saveReviewStart(store, today()),
      () => {
        setStep('playing')
        setGraded(null)
        window.scrollTo({ top: 0 })
      },
    )
  }, [store, save])

  const check = useCallback(
    async (items: MaterialExpression[]) => {
      if (!store) return
      const ids = items.map(({ id }) => id)
      const inputs = Object.fromEntries(items.map((item) => [item.id, draftInputs(draft, item, false)]))
      await save(
        () => saveReviewAnswers(store, ids, { inputs, hinted: draft.meaning, revealed: draft.revealed }, today()),
        () => {
          setGraded(ids)
          setDraft(EMPTY_DRAFT)
          window.scrollTo({ top: 0 })
        },
      )
    },
    [store, draft, save],
  )

  const next = useCallback(() => {
    setGraded(null)
    if (store?.notebook.review?.done) setStep('ended')
    window.scrollTo({ top: 0 })
  }, [store])

  const accept = useCallback(
    (wordId: string, on: boolean) => {
      if (store) void save(() => saveReviewAccepted(store, wordId, on))
    },
    [store, save],
  )

  const diffOf = useCallback((wordId: string) => requestOf(`review/${wordId}`), [requestOf])
  const explain = useCallback(
    async (wordId: string) => {
      if (store) await ask(`review/${wordId}`, (options) => explainReview(store, wordId, options))
    },
    [store, ask],
  )

  const value = useMemo<ReviewContextValue>(
    () => ({ step, graded, draft, setDraft, begin, check, next, accept, diffOf, explain, saving, error }),
    [step, graded, draft, begin, check, next, accept, diffOf, explain, saving, error],
  )

  return <ReviewContext.Provider value={value}>{children}</ReviewContext.Provider>
}

export function useReview(): ReviewContextValue {
  const value = useContext(ReviewContext)
  if (!value) throw new Error('useReview must be used inside ReviewProvider')
  return value
}
