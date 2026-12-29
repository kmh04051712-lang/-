'use client'

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { useMaterial } from '@/components/material-provider'
import { useNotebook } from '@/components/notebook-provider'
import { EMPTY_DRAFT, type StoryDraft } from '@/components/story-views'
import { today } from '@/lib/domain/dates'
import { folderErrorText } from '@/components/notebook-provider'
import { saveAnswers, saveStories } from '@/lib/files/intake'

interface StoryContextValue {
  /** 대목마다 쓰던 답과 연 힌트. 다른 화면에 다녀와도 남고, 채점하면 지운다. */
  draftOf: (first: string) => StoryDraft
  setDraft: (first: string, change: (now: StoryDraft) => StoryDraft) => void
  /** 방금 채점해 결과를 보여주는 대목의 첫 표현 */
  graded: string | null
  begin: (part: string) => Promise<void>
  check: (first: string) => Promise<void>
  /** 채점 결과를 닫고 다음 대목으로 간다. */
  next: () => void
  saving: boolean
  error: string | null
}

const StoryContext = createContext<StoryContextValue | null>(null)

export function StoryProvider({ children }: { children: ReactNode }) {
  const { store } = useNotebook()
  const { fileName, stay } = useMaterial()
  const [drafts, setDrafts] = useState<Record<string, StoryDraft>>({})
  const [shown, setShown] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const busy = useRef(false)

  useEffect(() => () => setDrafts({}), [store])
  // 다른 자료를 열면 채점 결과를 닫는다.
  useEffect(
    () => () => {
      setShown(null)
      setError(null)
    },
    [store, fileName],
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
      setError(folderErrorText(reason))
    } finally {
      busy.current = false
      setSaving(false)
    }
  }, [])

  const draftOf = useCallback((first: string) => drafts[`${fileName}/${first}`] ?? EMPTY_DRAFT, [drafts, fileName])
  const setDraft = useCallback(
    (first: string, change: (now: StoryDraft) => StoryDraft) => {
      const key = `${fileName}/${first}`
      setDrafts((now) => ({ ...now, [key]: change(now[key] ?? EMPTY_DRAFT) }))
    },
    [fileName],
  )

  const begin = useCallback(
    async (part: string) => {
      if (!store || !fileName) return
      stay()
      await save(() => saveStories(store, fileName, part))
    },
    [store, fileName, stay, save],
  )
  const check = useCallback(
    async (first: string) => {
      if (!store || !fileName) return
      const key = `${fileName}/${first}`
      const { inputs, meaning } = drafts[key] ?? EMPTY_DRAFT
      stay()
      await save(
        () => saveAnswers(store, fileName, first, { inputs, hinted: meaning }, today()),
        () => {
          setShown(first)
          setDrafts(({ [key]: _done, ...rest }) => rest)
          window.scrollTo({ top: 0 })
        },
      )
    },
    [store, fileName, drafts, stay, save],
  )
  const next = useCallback(() => {
    setShown(null)
    window.scrollTo({ top: 0 })
  }, [])

  const value = useMemo<StoryContextValue>(
    () => ({ draftOf, setDraft, graded: shown, begin, check, next, saving, error }),
    [draftOf, setDraft, shown, begin, check, next, saving, error],
  )

  return <StoryContext.Provider value={value}>{children}</StoryContext.Provider>
}

export function useStory(): StoryContextValue {
  const value = useContext(StoryContext)
  if (!value) throw new Error('useStory must be used inside StoryProvider')
  return value
}
