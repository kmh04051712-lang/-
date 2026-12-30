'use client'

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { toJobError, useMaterial, type JobError } from '@/components/material-provider'
import { useNotebook } from '@/components/notebook-provider'
import type { GeminiOptions } from '@/lib/ai/gemini'
import { today } from '@/lib/domain/dates'
import { storageErrorText } from '@/components/notebook-provider'
import { draftInputs, EMPTY_DRAFT, type StoryDraft } from '@/lib/domain/blanks'
import { currentBatch } from '@/lib/domain/picking'
import { batchOf, withoutUsage } from '@/lib/domain/words'
import { addUsage, explainAnswer, findMaterial, saveAccepted, saveAnswers, saveSpeaker, saveStories, saveStoryOptions, type StoryOptions } from '@/lib/files/intake'

/** "차이 보기"나 자세한 설명을 기다리는 중이거나 실패한 것 */
export interface AskRequest {
  /** 몇 번째 다시 시도인지 */
  retry: number
  error: JobError | null
}

export const isWaiting = (request: AskRequest | undefined): boolean => request !== undefined && !request.error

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
  /** 표현(MaterialExpression.id)마다. 물은 적이 없거나 끝났으면 없다. */
  diffOf: (id: string) => AskRequest | undefined
  /** 내 답과 원문의 차이를 묻는다. AI 요청 1번 (W5) */
  explain: (id: string) => Promise<void>
  /** 이 표현이 든 묶음의 자세한 설명 (D30) */
  usageOf: (id: string, file?: string) => AskRequest | undefined
  askUsage: (id: string, file?: string) => Promise<void>
  /** 다른 화면의 AI 요청도 여기서 기다린다. 같은 key는 한 번만 보낸다. */
  requestOf: (key: string) => AskRequest | undefined
  ask: (key: string, work: (options: GeminiOptions) => Promise<void>) => Promise<void>
  /** 단어마다 빈칸을 두는지 (D29) */
  wordBlanks: boolean
  /** 푸는 동안 문장 밑에 해석을 보이는지 (D31) */
  showKo: boolean
  setOptions: (change: StoryOptions) => void
  /** 그 문장을 말한 사람의 이름을 고친다 (D32). */
  rename: (sentence: number, name: string) => void
  /** 오타인 답을 정답으로 처리하거나 되돌린다 (D33). */
  accept: (id: string, on: boolean) => void
}

const StoryContext = createContext<StoryContextValue | null>(null)

export function StoryProvider({ children }: { children: ReactNode }) {
  const { store, apiKey, opened } = useNotebook()
  const { fileName, material, stay } = useMaterial()
  const [drafts, setDrafts] = useState<Record<string, StoryDraft>>({})
  const [shown, setShown] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const busy = useRef(false)
  const [asks, setAsks] = useState<Record<string, AskRequest>>({})
  const asking = useRef(new Map<string, AbortController>())

  useEffect(
    () => () => {
      setDrafts({})
      setAsks({})
      asking.current.forEach((controller) => controller.abort())
      asking.current = new Map()
    },
    [store],
  )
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
      setError(storageErrorText(reason))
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

  // 기다리는 동안 다음 대목으로 가도 된다. 답이 오면 저장돼 나중에 다시 볼 수 있다.
  const ask = useCallback(
    async (key: string, work: (options: GeminiOptions) => Promise<void>) => {
      const requests = asking.current
      if (requests.has(key)) return
      const controller = new AbortController()
      requests.set(key, controller)
      const show = (request: AskRequest | null) => {
        if (controller.signal.aborted) return
        setAsks(({ [key]: _old, ...rest }) => (request ? { ...rest, [key]: request } : rest))
      }
      show({ retry: 0, error: null })
      try {
        await work({ apiKey, signal: controller.signal, onRetry: (retry) => show({ retry, error: null }) })
        show(null)
      } catch (reason) {
        show({ retry: 0, error: toJobError(reason) })
      } finally {
        requests.delete(key)
      }
    },
    [apiKey],
  )
  const diffOf = useCallback((id: string) => asks[`${fileName}/${id}`], [asks, fileName])
  const explain = useCallback(
    async (id: string) => {
      if (store && fileName) await ask(`${fileName}/${id}`, (options) => explainAnswer(store, fileName, id, options))
    },
    [store, fileName, ask],
  )
  // 묶음마다 요청이 하나이므로, 묶음의 첫 표현으로 가리킨다.
  const usageKey = useCallback(
    (id: string, file: string | null) => {
      const saved = store && file ? findMaterial(store.notebook, file) : undefined
      const batch = saved && batchOf(saved, id)
      return `${file}/usage/${batch ? [...batch.items, ...(batch.met ?? [])][0] : id}`
    },
    [store],
  )
  const usageOf = useCallback(
    (id: string, file = fileName ?? undefined) => asks[usageKey(id, file ?? null)],
    [asks, usageKey, fileName],
  )
  const requestOf = useCallback((key: string) => asks[key], [asks])
  const askUsage = useCallback(
    async (id: string, file = fileName ?? undefined) => {
      const saved = store && file ? findMaterial(store.notebook, file) : undefined
      const batch = saved && batchOf(saved, id)
      if (!batch || withoutUsage(saved, batch).length === 0) return
      if (store && file) await ask(usageKey(id, file), (options) => addUsage(store, file, id, options))
    },
    [store, fileName, ask, usageKey],
  )

  const wordBlanks = opened?.notebook.settings?.wordBlanks ?? true
  const showKo = opened?.notebook.settings?.showKo ?? true
  const setOptions = useCallback(
    (change: StoryOptions) => {
      if (store) void save(() => saveStoryOptions(store, change))
    },
    [store, save],
  )

  const rename = useCallback(
    (sentence: number, name: string) => {
      if (store && fileName) void save(() => saveSpeaker(store, fileName, sentence, name))
    },
    [store, fileName, save],
  )

  const accept = useCallback(
    (id: string, on: boolean) => {
      if (store && fileName) void save(() => saveAccepted(store, fileName, id, on))
    },
    [store, fileName, save],
  )

  const begin = useCallback(
    async (part: string) => {
      if (!store || !fileName) return
      stay()
      await save(
        () => saveStories(store, fileName, part),
        () => {
          // 고르는 동안 준비하지 못했으면 푸는 동안 다시 해 본다 (D30).
          const saved = findMaterial(store.notebook, fileName)
          const batch = saved && currentBatch(saved, part)
          const first = batch && [...batch.items, ...(batch.met ?? [])][0]
          if (first) void askUsage(first)
        },
      )
    },
    [store, fileName, stay, save, askUsage],
  )
  const check = useCallback(
    async (first: string) => {
      if (!store || !fileName) return
      const key = `${fileName}/${first}`
      const draft = drafts[key] ?? EMPTY_DRAFT
      const items = material?.expressions.filter(({ id }) => id in draft.inputs) ?? []
      const inputs = Object.fromEntries(items.map((item) => [item.id, draftInputs(draft, item, false)]))
      stay()
      await save(
        () => saveAnswers(store, fileName, first, { inputs, hinted: draft.meaning, revealed: draft.revealed }, today()),
        () => {
          setShown(first)
          // 전에 시작한 이야기에는 설명이 없다. 실패한 적이 있으면 "다시 시도"에 맡긴다.
          if (!usageOf(first)) void askUsage(first)
          setDrafts(({ [key]: _done, ...rest }) => rest)
          window.scrollTo({ top: 0 })
        },
      )
    },
    [store, fileName, material, drafts, stay, save, usageOf, askUsage],
  )
  const next = useCallback(() => {
    setShown(null)
    window.scrollTo({ top: 0 })
  }, [])

  const value = useMemo<StoryContextValue>(
    () => ({ draftOf, setDraft, graded: shown, begin, check, next, saving, error, diffOf, explain, usageOf, askUsage, requestOf, ask, wordBlanks, showKo, setOptions, rename, accept }),
    [draftOf, setDraft, shown, begin, check, next, saving, error, diffOf, explain, usageOf, askUsage, requestOf, ask, wordBlanks, showKo, setOptions, rename, accept],
  )

  return <StoryContext.Provider value={value}>{children}</StoryContext.Provider>
}

export function useStory(): StoryContextValue {
  const value = useContext(StoryContext)
  if (!value) throw new Error('useStory must be used inside StoryProvider')
  return value
}
