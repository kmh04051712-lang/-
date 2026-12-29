'use client'

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { folderErrorText, useNotebook } from '@/components/notebook-provider'
import { AiError, type AiErrorKind } from '@/lib/ai/errors'
import { today } from '@/lib/domain/dates'
import { addBatch } from '@/lib/domain/picking'
import type { MaterialFile, PickChoice } from '@/lib/domain/types'
import { extractInto, findMaterial, savePick, saveText } from '@/lib/files/intake'

export interface JobError {
  /** folder: 폴더에 쓰지 못함. 나머지는 AI 요청의 실패 */
  kind: AiErrorKind | 'folder'
  message: string
}

/** 표현을 뽑는 일. 한 번에 하나만 한다. */
export interface Job {
  /** 문장을 저장하기 전이면 null */
  fileName: string | null
  /** 붙여 넣은 글. 저장된 자료에서 다시 하면 null */
  text: string | null
  /** 몇 번째 다시 시도인지 */
  retry: number
  error: JobError | null
}

interface MaterialContextValue {
  /** 넣기 화면에 쓰던 글. 다른 화면에 다녀와도 남는다. */
  draft: string
  setDraft: (text: string) => void
  job: Job | null
  running: boolean
  /** 화면 2에서 여는 자료 */
  fileName: string | null
  material: MaterialFile | undefined
  pickError: string | null
  select: (fileName: string) => void
  /** 글을 저장하고 표현을 뽑는다. 끝까지 되면 true */
  start: (text: string) => Promise<boolean>
  /** 저장된 문장에서 표현만 다시 뽑는다. */
  extractAgain: (fileName: string) => Promise<boolean>
  pick: (id: string, choice: PickChoice) => Promise<void>
  more: (part: string) => Promise<void>
}

const MaterialContext = createContext<MaterialContextValue | null>(null)

const isAbort = (error: unknown) => error instanceof DOMException && error.name === 'AbortError'

const toJobError = (error: unknown): JobError =>
  error instanceof AiError
    ? { kind: error.kind, message: error.detail }
    : { kind: 'folder', message: folderErrorText(error) }

export function MaterialProvider({ children }: { children: ReactNode }) {
  const { opened, store, apiKey } = useNotebook()
  const [draft, setDraft] = useState('')
  const [job, setJob] = useState<Job | null>(null)
  const [selected, setSelected] = useState<string | null>(null)
  const [pickError, setPickError] = useState<string | null>(null)
  const active = useRef<AbortController | null>(null)

  // 폴더를 닫으면 하던 요청을 멈춘다. 문장은 이미 저장돼 있다.
  useEffect(
    () => () => {
      active.current?.abort()
      active.current = null
      setJob(null)
      setSelected(null)
      setPickError(null)
    },
    [store],
  )

  const run = useCallback(
    async (text: string | null, savedName: string | null) => {
      if (!store || active.current) return false
      const controller = new AbortController()
      active.current = controller
      let fileName = savedName
      const show = (change: Partial<Job>) => {
        if (active.current === controller) setJob({ fileName, text, retry: 0, error: null, ...change })
      }

      show({})
      try {
        if (fileName === null && text !== null) fileName = await saveText(store, text, today())
        if (fileName === null) return false
        show({})
        await extractInto(store, fileName, today(), {
          apiKey,
          signal: controller.signal,
          onRetry: (retry) => show({ retry }),
        })
        if (active.current !== controller) return false
        setJob(null)
        setSelected(fileName)
        setPickError(null)
        // 그사이 새로 쓴 글은 지우지 않는다.
        setDraft((now) => (now.trim() === text ? '' : now))
        return true
      } catch (error) {
        if (!isAbort(error)) show({ error: toJobError(error) })
        return false
      } finally {
        if (active.current === controller) active.current = null
      }
    },
    [store, apiKey],
  )

  const start = useCallback((text: string) => run(text, null), [run])
  const extractAgain = useCallback(
    (fileName: string) => run(job?.fileName === fileName ? job.text : null, fileName),
    [run, job],
  )

  const select = useCallback((fileName: string) => {
    setSelected(fileName)
    setPickError(null)
  }, [])

  const notebook = opened?.notebook
  // 고른 자료가 없으면 가장 최근 자료를 연다.
  const fileName = notebook && findMaterial(notebook, selected) ? selected : (notebook?.materials[0]?.fileName ?? null)
  const material = notebook ? findMaterial(notebook, fileName) : undefined

  const saving = useCallback(async (work: () => Promise<void> | undefined) => {
    setPickError(null)
    try {
      await work()
    } catch (error) {
      setPickError(folderErrorText(error))
    }
  }, [])

  const pick = useCallback(
    (id: string, choice: PickChoice) =>
      saving(() => {
        if (!store || !fileName) return
        setSelected(fileName)
        return savePick(store, fileName, id, choice, today())
      }),
    [saving, store, fileName],
  )

  const more = useCallback(
    (part: string) =>
      saving(() =>
        store?.update((now) => {
          const current = findMaterial(now, fileName)
          return current && fileName ? { material: { fileName, material: addBatch(current, part) } } : {}
        }),
      ),
    [saving, store, fileName],
  )

  const running = job !== null && job.error === null
  const value = useMemo<MaterialContextValue>(
    () => ({ draft, setDraft, job, running, fileName, material, pickError, select, start, extractAgain, pick, more }),
    [draft, job, running, fileName, material, pickError, select, start, extractAgain, pick, more],
  )

  return <MaterialContext.Provider value={value}>{children}</MaterialContext.Provider>
}

export function useMaterial(): MaterialContextValue {
  const value = useContext(MaterialContext)
  if (!value) throw new Error('useMaterial must be used inside MaterialProvider')
  return value
}
